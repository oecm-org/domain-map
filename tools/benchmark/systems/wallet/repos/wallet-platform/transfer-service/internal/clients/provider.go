package clients

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"strings"
	"time"
)

// Provider charges and refunds cards at the payment provider. PROVIDER_BASE_URL decides which
// one: the provider itself in production, its sandbox in staging (see deploy/).
type Provider struct {
	baseURL string
	apiKey  string
}

func NewProvider(baseURL, keyFile string) *Provider {
	key, _ := os.ReadFile(keyFile)
	return &Provider{baseURL: baseURL, apiKey: strings.TrimSpace(string(key))}
}

// Charge returns the provider's reference; the result arrives later as a callback.
func (p *Provider) Charge(ctx context.Context, cardToken, amount, currency, movementID string) (string, error) {
	return p.post(ctx, "/charges", map[string]string{
		"cardToken": cardToken, "amount": amount, "currency": currency, "merchantReference": movementID,
	})
}

func (p *Provider) Refund(ctx context.Context, movementID, amount, currency string) (string, error) {
	return p.post(ctx, "/refunds", map[string]string{
		"merchantReference": movementID, "amount": amount, "currency": currency,
	})
}

func (p *Provider) post(ctx context.Context, path string, body any) (string, error) {
	payload, _ := json.Marshal(body)
	req, _ := http.NewRequestWithContext(ctx, http.MethodPost, p.baseURL+path, bytes.NewReader(payload))
	req.Header.Set("Authorization", "Bearer "+p.apiKey)
	req.Header.Set("Content-Type", "application/json")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		return "", err
	}
	defer res.Body.Close()
	if res.StatusCode >= 300 {
		return "", fmt.Errorf("provider %s: %s", path, res.Status)
	}
	var reply struct {
		ProviderReference string `json:"providerReference"`
	}
	return reply.ProviderReference, json.NewDecoder(res.Body).Decode(&reply)
}

// Retry calls fn up to attempts times, waiting first, then twice as long after each failure.
func Retry(ctx context.Context, attempts int, first time.Duration, fn func() (string, error)) (string, error) {
	wait := first
	var err error
	for i := 0; i < attempts; i++ {
		var out string
		if out, err = fn(); err == nil {
			return out, nil
		}
		select {
		case <-ctx.Done():
			return "", ctx.Err()
		case <-time.After(wait):
		}
		wait *= 2
	}
	return "", err
}
