package api

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestReviewEmailPersonalizationAndEscaping(t *testing.T) {
	text, html, err := renderReviewEmail(" Asha <script> ", []string{"Cafe & Snacks — Rs.25.00 — 2026-12-10", `<img src=x onerror=alert(1)>`}, 1, "https://example.com/review")
	if err != nil {
		t.Fatal(err)
	}
	for _, fragment := range []string{"Hi Asha <script>", "Cafe & Snacks", "https://example.com/review"} {
		if !strings.Contains(text, fragment) {
			t.Errorf("plain text missing %q", fragment)
		}
	}
	for _, fragment := range []string{"Hi Asha &lt;script&gt;", "Cafe &amp; Snacks", "&lt;img src=x onerror=alert(1)&gt;", "https://example.com/review", "1</strong> message"} {
		if !strings.Contains(html, fragment) {
			t.Errorf("HTML missing %q", fragment)
		}
	}
	if strings.Contains(html, "<script>") || strings.Contains(html, "<img src=x") {
		t.Fatal("user content was not escaped")
	}
}

func TestReviewEmailFallbackAndOldPayload(t *testing.T) {
	text, html, err := renderReviewEmail(" \n ", nil, 0, "https://example.com/review")
	if err != nil || !strings.Contains(text, "Hi there,") || !strings.Contains(html, "Hi there,") {
		t.Fatal("missing default greeting", err)
	}
	var payload reminderPayload
	if err := json.Unmarshal([]byte(`{"email":"person@example.com","subject":"old","text":"old body"}`), &payload); err != nil {
		t.Fatal(err)
	}
	if payload.HTML != "" || payload.Text != "old body" {
		t.Fatal("old stored reminder changed")
	}
}

func TestTestReminderEmailIsClearlyIdentified(t *testing.T) {
	text, html, err := renderReminderEmail("Asha", nil, 0, "https://example.com/review", true)
	if err != nil {
		t.Fatal(err)
	}
	for _, body := range []string{text, html} {
		if !strings.Contains(strings.ToLower(body), "test") || !strings.Contains(body, "scheduled reminder") || !strings.Contains(body, "nothing waiting for review") {
			t.Fatalf("test email is misleading: %s", body)
		}
	}
}

func TestTestReminderShowsReviewItems(t *testing.T) {
	text, html, err := renderReminderEmail("Asha", []string{"Coffee — Rs.25.00 — 2026-12-10"}, 1, "https://example.com/review", true)
	if err != nil {
		t.Fatal(err)
	}
	for _, body := range []string{text, html} {
		if !strings.Contains(body, "Coffee") || !strings.Contains(body, "Rs.25.00") || !strings.Contains(body, "test") {
			t.Fatalf("test email omitted review item: %s", body)
		}
	}
}
