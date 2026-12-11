package api

import (
	"crypto/rand"
	"crypto/rsa"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

func TestAccessTokenVerification(t *testing.T) {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	claims := jwt.RegisteredClaims{Issuer: "https://identity.example.com", Subject: "user-1", Audience: jwt.ClaimStrings{"expense-api"}, ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour))}
	sign := func(c jwt.RegisteredClaims) string {
		token, err := jwt.NewWithClaims(jwt.SigningMethodRS256, c).SignedString(key)
		if err != nil {
			t.Fatal(err)
		}
		return token
	}
	if subject, err := VerifyAccessToken(sign(claims), claims.Issuer, "expense-api", &key.PublicKey); err != nil || subject != "user-1" {
		t.Fatal("valid access token rejected")
	}
	for _, change := range []func(*jwt.RegisteredClaims){
		func(c *jwt.RegisteredClaims) { c.Audience = jwt.ClaimStrings{"other-api"} },
		func(c *jwt.RegisteredClaims) { c.Issuer = "https://attacker.example.com" },
		func(c *jwt.RegisteredClaims) { c.ExpiresAt = jwt.NewNumericDate(time.Now().Add(-time.Hour)) },
		func(c *jwt.RegisteredClaims) { c.ExpiresAt = nil },
		func(c *jwt.RegisteredClaims) { c.Subject = "" },
	} {
		bad := claims
		change(&bad)
		if _, err := VerifyAccessToken(sign(bad), claims.Issuer, "expense-api", &key.PublicKey); err == nil {
			t.Fatal("invalid claims accepted")
		}
	}
	hmac, err := jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte("wrong-key"))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := VerifyAccessToken(hmac, claims.Issuer, "expense-api", &key.PublicKey); err == nil {
		t.Fatal("wrong signing algorithm accepted")
	}
}
