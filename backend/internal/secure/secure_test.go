package secure

import (
	"bytes"
	"testing"
)

func TestPayloadEncryption(t *testing.T) {
	c, err := NewCipher(bytes.Repeat([]byte{7}, 32))
	if err != nil {
		t.Fatal(err)
	}
	plain := []byte("private bank transaction")
	first, err := c.Encrypt(plain, "user-a")
	if err != nil {
		t.Fatal(err)
	}
	second, err := c.Encrypt(plain, "user-a")
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Equal(first, second) || bytes.Contains(first, plain) {
		t.Fatal("ciphertext must use unique nonces and hide the payload")
	}
	got, err := c.Decrypt(first, "user-a")
	if err != nil || !bytes.Equal(got, plain) {
		t.Fatal("round trip failed")
	}
	if _, err = c.Decrypt(first, "user-b"); err == nil {
		t.Fatal("ciphertext accepted under another owner")
	}
	first[len(first)-1] ^= 1
	if _, err = c.Decrypt(first, "user-a"); err == nil {
		t.Fatal("tampered ciphertext accepted")
	}
}

func TestTokens(t *testing.T) {
	a, hash, err := Token()
	if err != nil {
		t.Fatal(err)
	}
	b, _, err := Token()
	if err != nil {
		t.Fatal(err)
	}
	if a == b || len(hash) != 32 || !bytes.Equal(Hash(a), hash) {
		t.Fatal("bad credential generation")
	}
}
