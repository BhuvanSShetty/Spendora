//go:build integration

package api

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"expensetracker/internal/config"
	"expensetracker/internal/database"
	"expensetracker/internal/domain"
	store "expensetracker/internal/repositories"
	"expensetracker/internal/secure"
	"github.com/jackc/pgx/v5/pgxpool"
)

const testToken = "integration-test-token-at-least-32-characters"

type testResponse struct {
	Status int
	Header http.Header
	Body   []byte
}

func call(base, token, method, path string, input any, headers map[string]string) (testResponse, error) {
	var body io.Reader
	if input != nil {
		b, err := json.Marshal(input)
		if err != nil {
			return testResponse{}, err
		}
		body = bytes.NewReader(b)
	}
	r, err := http.NewRequest(method, base+path, body)
	if err != nil {
		return testResponse{}, err
	}
	if token != "" {
		r.Header.Set("Authorization", "Bearer "+token)
	}
	if input != nil {
		r.Header.Set("Content-Type", "application/json")
	}
	for key, value := range headers {
		r.Header.Set(key, value)
	}
	client := &http.Client{Timeout: 15 * time.Second}
	response, err := client.Do(r)
	if err != nil {
		return testResponse{}, err
	}
	defer response.Body.Close()
	b, err := io.ReadAll(response.Body)
	return testResponse{Status: response.StatusCode, Header: response.Header, Body: b}, err
}

func mustCall(t *testing.T, base, token, method, path string, input any, headers map[string]string, status int) testResponse {
	t.Helper()
	response, err := call(base, token, method, path, input, headers)
	if err != nil {
		t.Fatal(err)
	}
	if response.Status != status {
		t.Fatalf("%s %s: got %d, want %d: %s", method, path, response.Status, status, response.Body)
	}
	return response
}

func decodeResponse[T any](t *testing.T, response testResponse) T {
	t.Helper()
	var result T
	if err := json.Unmarshal(response.Body, &result); err != nil {
		t.Fatal(err)
	}
	return result
}

func testServer(t *testing.T, pool *pgxpool.Pool) (*httptest.Server, domain.User) {
	t.Helper()
	db := store.New(pool)
	u, err := db.Identity(context.Background(), "integration", domain.NewID())
	if err != nil {
		t.Fatal(err)
	}
	if err = db.GrantCapture(context.Background(), u.ID, "manual", 30); err != nil {
		t.Fatal(err)
	}
	cipher, err := secure.NewCipher(bytes.Repeat([]byte{42}, 32))
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(New(config.Config{Environment: "local", DevAccessToken: testToken}, db, cipher, slog.New(slog.NewTextHandler(io.Discard, nil)), u.ID).Handler())
	t.Cleanup(func() { server.Close(); _, _ = pool.Exec(context.Background(), `DELETE FROM users WHERE id=$1`, u.ID) })
	return server, u
}

func TestPostgreSQLAPI(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Fatal("integration tests require TEST_DATABASE_URL; use compose.test.yaml")
	}
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatal("invalid test database configuration")
	}
	if !strings.HasSuffix(cfg.ConnConfig.Database, "_test") {
		t.Fatal("test database name must end in _test")
	}
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	pool, err := database.Open(ctx, dsn, "local")
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err = database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	if err = database.Migrate(ctx, pool); err != nil {
		t.Fatalf("migration replay: %v", err)
	}

	t.Run("retry_and_concurrent_capture", func(t *testing.T) {
		server, u := testServer(t, pool)
		input := domain.CaptureInput{ClientEventID: domain.NewID(), Sender: "BANK", Message: "Debited INR 450 at CAFE", MessageReceivedAt: time.Now().Add(-time.Minute)}
		headers := map[string]string{"Idempotency-Key": input.ClientEventID}
		first := decodeResponse[domain.Capture](t, mustCall(t, server.URL, testToken, "POST", "/v1/captures", input, headers, 201))
		retry := mustCall(t, server.URL, testToken, "POST", "/v1/captures", input, headers, 201)
		if second := decodeResponse[domain.Capture](t, retry); second.ID != first.ID || retry.Header.Get("Idempotent-Replay") != "true" {
			t.Fatal("capture retry created another event")
		}
		input.Message = "Debited INR 900 at CAFE"
		mustCall(t, server.URL, testToken, "POST", "/v1/captures", input, headers, 409)
		input.ClientEventID = domain.NewID()
		headers = map[string]string{"Idempotency-Key": input.ClientEventID}
		results := make(chan testResponse, 8)
		failures := make(chan error, 8)
		for range 8 {
			go func() {
				r, e := call(server.URL, testToken, "POST", "/v1/captures", input, headers)
				results <- r
				failures <- e
			}()
		}
		var id string
		for range 8 {
			r := <-results
			e := <-failures
			if e != nil {
				t.Fatal(e)
			}
			if r.Status != 201 {
				t.Fatalf("concurrent capture: %d %s", r.Status, r.Body)
			}
			c := decodeResponse[domain.Capture](t, r)
			if id == "" {
				id = c.ID
			}
			if id != c.ID {
				t.Fatal("concurrent retries created multiple captures")
			}
		}
		var count int
		if err = pool.QueryRow(ctx, `SELECT count(*) FROM transactions WHERE user_id=$1`, u.ID).Scan(&count); err != nil || count != 2 {
			t.Fatalf("got %d transactions; want 2: %v", count, err)
		}

		ignored := domain.CaptureInput{
			ClientEventID:     domain.NewID(),
			Sender:            "BANK",
			Message:           "Your OTP 123456 for purchase INR 450",
			MessageReceivedAt: time.Now().Add(-time.Minute),
		}
		ignoredHeaders := map[string]string{"Idempotency-Key": ignored.ClientEventID}
		ignoredCapture := decodeResponse[domain.Capture](t, mustCall(t, server.URL, testToken, "POST", "/v1/captures", ignored, ignoredHeaders, 201))
		if ignoredCapture.Status != "ignored" || ignoredCapture.Reason != "non_transaction_or_unsuccessful" {
			t.Fatalf("unexpected ignored capture: %+v", ignoredCapture)
		}
		var payloadMissing bool
		var reason string
		if err = pool.QueryRow(ctx, `SELECT encrypted_payload IS NULL, reason FROM capture_events WHERE user_id=$1 AND id=$2`, u.ID, ignoredCapture.ID).Scan(&payloadMissing, &reason); err != nil {
			t.Fatal(err)
		}
		if !payloadMissing || reason != ignoredCapture.Reason {
			t.Fatalf("ignored capture payload missing=%v reason=%q", payloadMissing, reason)
		}
		ignoredRetry := mustCall(t, server.URL, testToken, "POST", "/v1/captures", ignored, ignoredHeaders, 201)
		if retry := decodeResponse[domain.Capture](t, ignoredRetry); retry.ID != ignoredCapture.ID || ignoredRetry.Header.Get("Idempotent-Replay") != "true" {
			t.Fatal("ignored capture retry did not return the persisted receipt")
		}
	})

	t.Run("capture_remarks_remain_in_review_and_are_scoped", func(t *testing.T) {
		server, _ := testServer(t, pool)
		issue := func(name string) string {
			return decodeResponse[struct {
				Token string `json:"token"`
			}](t, mustCall(t, server.URL, testToken, "POST", "/v1/capture-credentials", map[string]any{"name": name, "expires_in_days": 30}, nil, 201)).Token
		}
		key, other := issue("phone"), issue("other device")
		submit := func() domain.Capture {
			input := domain.CaptureInput{ClientEventID: domain.NewID(), Sender: "BANK", Message: "Debited INR 100 at CAFE", MessageReceivedAt: time.Now().Add(-time.Minute)}
			return decodeResponse[domain.Capture](t, mustCall(t, server.URL, key, "POST", "/v1/captures", input, map[string]string{"Idempotency-Key": input.ClientEventID}, 201))
		}
		chosen, skipped := submit(), submit()
		path := "/v1/captures/" + chosen.ID + "/remarks"
		mustCall(t, server.URL, other, "POST", path, map[string]string{"remarks": "forbidden"}, nil, 404)
		mustCall(t, server.URL, key, "GET", "/v1/transactions", nil, nil, 403)
		mustCall(t, server.URL, key, "POST", path, map[string]string{"remarks": "Lunch"}, nil, 200)
		mustCall(t, server.URL, key, "POST", path, map[string]string{"remarks": "Lunch"}, nil, 200)
		mustCall(t, server.URL, key, "POST", path, map[string]string{"remarks": "different"}, nil, 409)
		result := decodeResponse[domain.Transaction](t, mustCall(t, server.URL, testToken, "GET", "/v1/transactions/"+*chosen.TransactionID, nil, nil, 200))
		if result.ReviewStatus != "needs_review" || result.Remarks != "Lunch" {
			t.Fatal("remarks were not stored in review")
		}
		pending := decodeResponse[domain.Transaction](t, mustCall(t, server.URL, testToken, "GET", "/v1/transactions/"+*skipped.TransactionID, nil, nil, 200))
		if pending.ReviewStatus != "needs_review" || pending.Remarks != "" {
			t.Fatal("skipped capture did not remain in review")
		}
	})

	t.Run("android_device_session_is_scoped_and_does_not_change_ios_keys", func(t *testing.T) {
		server, other := testServer(t, pool)
		email := "android-" + domain.NewID() + "@example.test"
		register := mustCall(t, server.URL, "", "POST", "/v1/auth/register", map[string]string{"email": email, "password": "test-password-is-long"}, nil, 200)
		access := decodeResponse[struct {
			Access string `json:"access_token"`
		}](t, register).Access
		var userID string
		if err := pool.QueryRow(ctx, `SELECT user_id::text FROM local_sign_in WHERE email=$1`, email).Scan(&userID); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _, _ = pool.Exec(context.Background(), `DELETE FROM users WHERE id=$1`, userID) })
		device := decodeResponse[struct {
			Token string `json:"token"`
			ID    string `json:"credential_id"`
		}](t, mustCall(t, server.URL, access, "POST", "/v1/android/session", map[string]string{}, nil, 201))
		if !strings.HasPrefix(device.Token, "et_android_") || !domain.ValidID(device.ID) {
			t.Fatal("invalid Android credential")
		}
		var owner string
		var expiry time.Time
		if err := pool.QueryRow(ctx, `SELECT user_id::text,expires_at FROM capture_credentials WHERE id=$1`, device.ID).Scan(&owner, &expiry); err != nil || owner != userID || owner == other.ID || expiry.Year() != 9999 {
			t.Fatalf("incorrect Android credential owner or expiry: %v", err)
		}
		mustCall(t, server.URL, device.Token, "POST", "/v1/capture-tests", map[string]string{}, nil, 200)
		message := domain.CaptureInput{ClientEventID: domain.NewID(), Sender: "BANK", Message: "Account debited Rs.250 at CAFE", MessageReceivedAt: time.Now().Add(-time.Minute)}
		captured := decodeResponse[domain.Capture](t, mustCall(t, server.URL, device.Token, "POST", "/v1/captures", message, map[string]string{"Idempotency-Key": message.ClientEventID}, 201))
		var captureOwner string
		if err := pool.QueryRow(ctx, `SELECT user_id::text FROM capture_events WHERE id=$1`, captured.ID).Scan(&captureOwner); err != nil || captureOwner != userID {
			t.Fatalf("capture not linked to signed-in account: %v", err)
		}
		mustCall(t, server.URL, device.Token, "GET", "/v1/transactions", nil, nil, 403)
		mustCall(t, server.URL, device.Token, "POST", "/v1/android/session", map[string]string{}, nil, 403)
		mustCall(t, server.URL, testToken, "DELETE", "/v1/capture-credentials/"+device.ID, nil, nil, 404)
		ios := decodeResponse[struct {
			Token string `json:"token"`
		}](t, mustCall(t, server.URL, access, "POST", "/v1/capture-credentials", map[string]any{"name": "iPhone", "expires_in_days": 30}, nil, 201)).Token
		mustCall(t, server.URL, ios, "DELETE", "/v1/android/session", nil, nil, 403)
		mustCall(t, server.URL, device.Token, "DELETE", "/v1/android/session", nil, nil, 204)
		mustCall(t, server.URL, device.Token, "POST", "/v1/capture-tests", map[string]string{}, nil, 401)
		mustCall(t, server.URL, ios, "POST", "/v1/capture-tests", map[string]string{}, nil, 200)
	})

	t.Run("android_password_login_with_production_origin", func(t *testing.T) {
		cipher, err := secure.NewCipher(bytes.Repeat([]byte{42}, 32))
		if err != nil {
			t.Fatal(err)
		}
		const webOrigin = "https://spendora-web-5zc5.onrender.com"
		config := config.Config{Environment: "production", AuthMode: "password", SessionSigningKey: testToken, CORSOrigins: []string{webOrigin}}
		server := httptest.NewServer(New(config, store.New(pool), cipher, slog.New(slog.NewTextHandler(io.Discard, nil)), "").Handler())
		defer server.Close()
		email := "android-prod-" + domain.NewID() + "@example.test"
		credentials := map[string]string{"email": email, "password": "test-password-is-long"}
		mustCall(t, server.URL, "", "POST", "/v1/auth/register", credentials, nil, 403)
		response := mustCall(t, server.URL, "", "POST", "/v1/auth/register", credentials, map[string]string{"Origin": webOrigin}, 200)
		access := decodeResponse[struct {
			Access string `json:"access_token"`
		}](t, response).Access
		var userID string
		if err := pool.QueryRow(ctx, `SELECT user_id::text FROM local_sign_in WHERE email=$1`, email).Scan(&userID); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _, _ = pool.Exec(context.Background(), `DELETE FROM users WHERE id=$1`, userID) })
		device := decodeResponse[struct {
			Token string `json:"token"`
		}](t, mustCall(t, server.URL, access, "POST", "/v1/android/session", map[string]string{}, nil, 201))
		mustCall(t, server.URL, device.Token, "DELETE", "/v1/android/session", nil, nil, 204)
	})

	t.Run("ownership_and_credential_scope", func(t *testing.T) {
		a, _ := testServer(t, pool)
		b, _ := testServer(t, pool)
		cat := decodeResponse[domain.Category](t, mustCall(t, a.URL, testToken, "POST", "/v1/categories", map[string]string{"name": "Food", "kind": "expense"}, nil, 201))
		renamed := decodeResponse[domain.Category](t, mustCall(t, a.URL, testToken, "PUT", "/v1/categories/"+cat.ID+"/name", map[string]string{"name": " Groceries "}, nil, 200))
		if renamed.Name != "Groceries" || renamed.ID != cat.ID {
			t.Fatalf("unexpected renamed category: %+v", renamed)
		}
		mustCall(t, a.URL, testToken, "PUT", "/v1/categories/"+cat.ID+"/name", map[string]string{"name": "  "}, nil, 422)
		other := decodeResponse[domain.Category](t, mustCall(t, a.URL, testToken, "POST", "/v1/categories", map[string]string{"name": "Transit", "kind": "expense"}, nil, 201))
		mustCall(t, a.URL, testToken, "PUT", "/v1/categories/"+other.ID+"/name", map[string]string{"name": "groceries"}, nil, 409)
		mustCall(t, b.URL, testToken, "PUT", "/v1/categories/"+cat.ID+"/name", map[string]string{"name": "Foreign"}, nil, 404)
		input := domain.TransactionInput{CategoryID: &cat.ID, AmountMinor: 45000, Currency: "INR", Kind: "expense", TransactionDate: "2026-12-05", ReviewStatus: "confirmed"}
		created := decodeResponse[domain.Transaction](t, mustCall(t, a.URL, testToken, "POST", "/v1/transactions", input, map[string]string{"Idempotency-Key": domain.NewID()}, 201))
		mustCall(t, b.URL, testToken, "GET", "/v1/transactions/"+created.ID, nil, nil, 404)
		mustCall(t, b.URL, testToken, "POST", "/v1/transactions", input, map[string]string{"Idempotency-Key": domain.NewID()}, 422)
		response := mustCall(t, a.URL, testToken, "POST", "/v1/capture-credentials", map[string]any{"name": "iPhone", "expires_in_days": 30}, nil, 201)
		credential := decodeResponse[struct {
			Token      string           `json:"token"`
			Credential store.Credential `json:"credential"`
		}](t, response)
		mustCall(t, a.URL, credential.Token, "POST", "/v1/capture-tests", nil, nil, 200)
		mustCall(t, a.URL, credential.Token, "GET", "/v1/transactions", nil, nil, 403)
		mustCall(t, a.URL, credential.Token, "POST", "/v1/capture-credentials", map[string]any{"name": "forbidden"}, nil, 403)
		mustCall(t, a.URL, testToken, "DELETE", "/v1/capture-credentials/"+credential.Credential.ID, nil, nil, 204)
		mustCall(t, a.URL, credential.Token, "POST", "/v1/capture-tests", nil, nil, 401)
	})

	t.Run("delete_category_preserves_transactions", func(t *testing.T) {
		a, user := testServer(t, pool)
		b, _ := testServer(t, pool)
		cat := decodeResponse[domain.Category](t, mustCall(t, a.URL, testToken, "POST", "/v1/categories", map[string]string{"name": "Food", "kind": "expense"}, nil, 201))
		other := decodeResponse[domain.Category](t, mustCall(t, a.URL, testToken, "POST", "/v1/categories", map[string]string{"name": "Travel", "kind": "expense"}, nil, 201))
		input := domain.TransactionInput{CategoryID: &cat.ID, AmountMinor: 45000, Currency: "INR", Kind: "expense", TransactionDate: "2026-12-05", ReviewStatus: "confirmed"}
		active := decodeResponse[domain.Transaction](t, mustCall(t, a.URL, testToken, "POST", "/v1/transactions", input, map[string]string{"Idempotency-Key": domain.NewID()}, 201))
		deleted := decodeResponse[domain.Transaction](t, mustCall(t, a.URL, testToken, "POST", "/v1/transactions", input, map[string]string{"Idempotency-Key": domain.NewID()}, 201))
		mustCall(t, a.URL, testToken, "DELETE", "/v1/transactions/"+deleted.ID, nil, map[string]string{"If-Match": "\"1\""}, 204)
		for _, month := range []string{"2026-11", "2026-12"} {
			mustCall(t, a.URL, testToken, "PUT", "/v1/budgets/"+month+"/"+cat.ID, map[string]any{"limit_minor": "100000", "expected_version": 0}, nil, 200)
		}
		mustCall(t, a.URL, testToken, "PUT", "/v1/budgets/2026-12/"+other.ID, map[string]any{"limit_minor": "200000", "expected_version": 0}, nil, 200)
		mustCall(t, b.URL, testToken, "DELETE", "/v1/categories/"+cat.ID, nil, nil, 404)
		mustCall(t, a.URL, testToken, "DELETE", "/v1/categories/"+cat.ID, nil, nil, 204)
		mustCall(t, a.URL, testToken, "DELETE", "/v1/categories/"+cat.ID, nil, nil, 404)
		kept := decodeResponse[domain.Transaction](t, mustCall(t, a.URL, testToken, "GET", "/v1/transactions/"+active.ID, nil, nil, 200))
		if kept.CategoryID != nil || kept.AmountMinor != input.AmountMinor || kept.ReviewStatus != "confirmed" || kept.Version != active.Version+1 {
			t.Fatalf("transaction was not preserved as uncategorised: %+v", kept)
		}
		var detached bool
		if err := pool.QueryRow(ctx, `SELECT category_id IS NULL FROM transactions WHERE user_id=$1 AND id=$2 AND deleted_at IS NOT NULL`, user.ID, deleted.ID).Scan(&detached); err != nil || !detached {
			t.Fatalf("soft-deleted transaction was not detached: %v", err)
		}
		type budgetList struct {
			Items []domain.Budget `json:"items"`
		}
		for _, month := range []string{"2026-11", "2026-12"} {
			items := decodeResponse[budgetList](t, mustCall(t, a.URL, testToken, "GET", "/v1/budgets?month="+month, nil, nil, 200)).Items
			for _, item := range items {
				if item.CategoryID == cat.ID {
					t.Fatal("deleted category budget remained")
				}
			}
			if month == "2026-12" && (len(items) != 1 || items[0].CategoryID != other.ID) {
				t.Fatalf("unrelated budget was changed: %+v", items)
			}
		}
		d := decodeResponse[domain.Dashboard](t, mustCall(t, a.URL, testToken, "GET", "/v1/dashboard?month=2026-12", nil, nil, 200))
		if d.NetSpendingMinor != "45000" || len(d.Categories) != 1 || d.Categories[0].Name != "Uncategorised" {
			t.Fatalf("incorrect totals after category deletion: %+v", d)
		}
		mustCall(t, a.URL, testToken, "POST", "/v1/categories", map[string]string{"name": "Food", "kind": "expense"}, nil, 201)
	})

	t.Run("optimistic_edits_and_pagination", func(t *testing.T) {
		server, _ := testServer(t, pool)
		input := domain.TransactionInput{AmountMinor: 45000, Currency: "INR", Kind: "expense", TransactionDate: "2026-12-05", ReviewStatus: "needs_review"}
		first := decodeResponse[domain.Transaction](t, mustCall(t, server.URL, testToken, "POST", "/v1/transactions", input, map[string]string{"Idempotency-Key": domain.NewID()}, 201))
		mustCall(t, server.URL, testToken, "POST", "/v1/transactions", input, map[string]string{"Idempotency-Key": domain.NewID()}, 201)
		page := decodeResponse[store.TransactionPage](t, mustCall(t, server.URL, testToken, "GET", "/v1/transactions?limit=1", nil, nil, 200))
		if len(page.Items) != 1 || page.NextCursor == "" {
			t.Fatal("missing pagination cursor")
		}
		next := decodeResponse[store.TransactionPage](t, mustCall(t, server.URL, testToken, "GET", "/v1/transactions?limit=1&cursor="+page.NextCursor, nil, nil, 200))
		if len(next.Items) != 1 || next.Items[0].ID == page.Items[0].ID {
			t.Fatal("pagination skipped or repeated a row")
		}
		path := "/v1/transactions/" + first.ID
		mustCall(t, server.URL, testToken, "PUT", path, input, nil, 428)
		mustCall(t, server.URL, testToken, "PUT", path, input, map[string]string{"If-Match": "\"2\""}, 409)
		input.Remarks = "Updated on website"
		updated := decodeResponse[domain.Transaction](t, mustCall(t, server.URL, testToken, "PUT", path, input, map[string]string{"If-Match": "\"1\""}, 200))
		if updated.Version != 2 {
			t.Fatal("edit did not increment version")
		}
		mustCall(t, server.URL, testToken, "DELETE", path, nil, map[string]string{"If-Match": "\"1\""}, 409)
		mustCall(t, server.URL, testToken, "DELETE", path, nil, map[string]string{"If-Match": "\"2\""}, 204)
		mustCall(t, server.URL, testToken, "GET", path, nil, nil, 404)
	})

	t.Run("financial_totals_and_budget_conflicts", func(t *testing.T) {
		server, _ := testServer(t, pool)
		cat := decodeResponse[domain.Category](t, mustCall(t, server.URL, testToken, "POST", "/v1/categories", map[string]string{"name": "Food", "kind": "expense"}, nil, 201))
		var pendingRefund domain.Transaction
		for _, item := range []struct {
			kind, status string
			amount       int64
			category     *string
		}{
			{"expense", "confirmed", 45000, &cat.ID}, {"refund", "confirmed", 5000, &cat.ID}, {"refund", "needs_review", 15000, &cat.ID},
			{"expense", "needs_review", 1000, nil}, {"income", "needs_review", 75000, nil}, {"expense", "excluded", 90000, &cat.ID},
			{"transfer", "confirmed", 200000, nil}, {"income", "confirmed", 999999, nil},
		} {
			input := domain.TransactionInput{AmountMinor: item.amount, Currency: "INR", Kind: item.kind, CategoryID: item.category, ReviewStatus: item.status, TransactionDate: "2026-12-05"}
			created := decodeResponse[domain.Transaction](t, mustCall(t, server.URL, testToken, "POST", "/v1/transactions", input, map[string]string{"Idempotency-Key": domain.NewID()}, 201))
			if item.kind == "refund" && item.status == "needs_review" {
				pendingRefund = created
			}
		}
		path := "/v1/budgets/2026-12/" + cat.ID
		mustCall(t, server.URL, testToken, "PUT", path, map[string]any{"limit_minor": "100000", "expected_version": 0}, nil, 200)
		mustCall(t, server.URL, testToken, "PUT", path, map[string]any{"limit_minor": "90000", "expected_version": 0}, nil, 409)
		d := decodeResponse[domain.Dashboard](t, mustCall(t, server.URL, testToken, "GET", "/v1/dashboard?month=2026-12", nil, nil, 200))
		if d.NetSpendingMinor != "41000" || d.RemainingMinor != "59000" || d.NeedsReview != 3 {
			t.Fatalf("incorrect report: %+v", d)
		}
		if len(d.Categories) != 2 {
			t.Fatal("missing category totals")
		}
		pendingRefund.TransactionInput.ReviewStatus = "confirmed"
		mustCall(t, server.URL, testToken, "PUT", "/v1/transactions/"+pendingRefund.ID, pendingRefund.TransactionInput, map[string]string{"If-Match": "\"1\""}, 200)
		confirmed := decodeResponse[domain.Dashboard](t, mustCall(t, server.URL, testToken, "GET", "/v1/dashboard?month=2026-12", nil, nil, 200))
		if confirmed.NetSpendingMinor != "26000" || confirmed.RemainingMinor != "74000" || confirmed.NeedsReview != 2 {
			t.Fatalf("confirmed refund not reflected: %+v", confirmed)
		}
		mustCall(t, server.URL, testToken, "PUT", path, map[string]any{"limit_minor": "120000", "expected_version": 1}, nil, 200)
		mustCall(t, server.URL, testToken, "PUT", path, map[string]any{"limit_minor": "130000", "expected_version": 1}, nil, 409)
	})

	t.Run("capture_available_without_entitlement", func(t *testing.T) {
		server, u := testServer(t, pool)
		if _, err = pool.Exec(ctx, `UPDATE subscriptions SET period_end=now()-interval '1 second' WHERE user_id=$1`, u.ID); err != nil {
			t.Fatal(err)
		}
		mustCall(t, server.URL, testToken, "POST", "/v1/capture-tests", nil, nil, 200)
		mustCall(t, server.URL, testToken, "POST", "/v1/capture-credentials", map[string]string{"name": "iPhone"}, nil, 201)
		mustCall(t, server.URL, testToken, "GET", "/v1/transactions", nil, nil, 200)
	})
}
