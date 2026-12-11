package secure

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
)

func Token() (string, []byte, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", nil, err
	}
	token := "et_capture_" + base64.RawURLEncoding.EncodeToString(b)
	return token, Hash(token), nil
}

func Hash(value string) []byte {
	h := sha256.Sum256([]byte(value))
	return h[:]
}

type Cipher struct{ aead cipher.AEAD }

func NewCipher(key []byte) (*Cipher, error) {
	if len(key) != 32 {
		return nil, errors.New("encryption requires 32 bytes")
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	aead, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	return &Cipher{aead: aead}, nil
}

// userID is authenticated associated data, preventing ciphertext reassignment.
func (c *Cipher) Encrypt(plaintext []byte, userID string) ([]byte, error) {
	nonce := make([]byte, c.aead.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		return nil, err
	}
	return c.aead.Seal(nonce, nonce, plaintext, []byte(userID)), nil
}

func (c *Cipher) Decrypt(data []byte, userID string) ([]byte, error) {
	n := c.aead.NonceSize()
	if len(data) < n {
		return nil, errors.New("invalid encrypted payload")
	}
	return c.aead.Open(nil, data[:n], data[n:], []byte(userID))
}
