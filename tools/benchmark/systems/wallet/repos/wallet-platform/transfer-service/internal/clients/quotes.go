package clients

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"

	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/movement"
)

// Quotes confirms exchange quotes at the exchange quote service before a converting transfer.
type Quotes struct{ baseURL string }

type Quote struct {
	QuoteID string `json:"quoteId"`
	Rate    string `json:"rate"`
	Buy     Money  `json:"buy"`
}

func NewQuotes(baseURL string) *Quotes { return &Quotes{baseURL: baseURL} }

func (q *Quotes) Confirm(ctx context.Context, quoteID string) (Quote, error) {
	req, _ := http.NewRequestWithContext(ctx, http.MethodPost, q.baseURL+"/quotes/"+quoteID+"/confirmation", nil)
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		return Quote{}, err
	}
	defer res.Body.Close()
	switch res.StatusCode {
	case http.StatusOK:
		var quote Quote
		return quote, json.NewDecoder(res.Body).Decode(&quote)
	case http.StatusConflict:
		return Quote{}, movement.ErrQuoteExpired
	default:
		return Quote{}, fmt.Errorf("quote confirmation: %s", res.Status)
	}
}
