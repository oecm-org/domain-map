// Package api is the internal HTTP API of the transfer service, called by the API gateway.
package api

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"

	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/clients"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/events"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/ledger"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/movement"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/payment"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/refund"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/store"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/topup"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/transfer"
)

type Deps struct {
	Store    *store.Store
	Risk     *clients.Risk
	Wallet   *clients.Wallet
	Quotes   *clients.Quotes
	Provider *clients.Provider
	Events   *events.Publisher
	Ledger   *ledger.Publisher
	Logger   *slog.Logger
}

func Routes(d Deps) http.Handler {
	mux := http.NewServeMux()
	topUps := topup.Service{Store: d.Store, Risk: d.Risk, Provider: d.Provider}
	transfers := transfer.Service{Store: d.Store, Risk: d.Risk, Wallet: d.Wallet, Quotes: d.Quotes, Events: d.Events, Ledger: d.Ledger}
	results := payment.Service{Store: d.Store, Wallet: d.Wallet, Events: d.Events, Ledger: d.Ledger, Logger: d.Logger}
	refunds := refund.Service{Store: d.Store, Provider: d.Provider}

	mux.HandleFunc("POST /internal/top-ups", func(w http.ResponseWriter, r *http.Request) {
		var cmd topup.Command
		if !decode(w, r, &cmd) {
			return
		}
		m, err := topUps.Start(r.Context(), cmd)
		respond(w, http.StatusAccepted, m, err)
	})
	mux.HandleFunc("POST /internal/transfers", func(w http.ResponseWriter, r *http.Request) {
		var cmd transfer.Command
		if !decode(w, r, &cmd) {
			return
		}
		m, err := transfers.Run(r.Context(), cmd)
		respond(w, http.StatusCreated, m, err)
	})
	mux.HandleFunc("POST /internal/payment-results", func(w http.ResponseWriter, r *http.Request) {
		var result payment.Result
		if !decode(w, r, &result) {
			return
		}
		err := results.Apply(r.Context(), result)
		respond(w, http.StatusNoContent, nil, err)
	})
	// Called by the support tools once a refund is approved; not in the published API.
	mux.HandleFunc("POST /internal/refunds/{topUpMovementId}", func(w http.ResponseWriter, r *http.Request) {
		err := refunds.Start(r.Context(), r.PathValue("topUpMovementId"))
		respond(w, http.StatusAccepted, nil, err)
	})
	return mux
}

func decode(w http.ResponseWriter, r *http.Request, into any) bool {
	if err := json.NewDecoder(r.Body).Decode(into); err != nil {
		http.Error(w, "malformed request", http.StatusBadRequest)
		return false
	}
	return true
}

// respond writes the result, or a problem with the movement's error code (422 for the
// business rejections listed in package movement).
func respond(w http.ResponseWriter, status int, body any, err error) {
	w.Header().Set("Content-Type", "application/json")
	var rejection *movement.Rejection
	switch {
	case errors.As(err, &rejection):
		w.Header().Set("Content-Type", "application/problem+json")
		w.WriteHeader(http.StatusUnprocessableEntity)
		_ = json.NewEncoder(w).Encode(map[string]string{"type": rejection.Code, "title": rejection.Message})
	case err != nil:
		w.WriteHeader(http.StatusInternalServerError)
	default:
		w.WriteHeader(status)
		if body != nil {
			_ = json.NewEncoder(w).Encode(body)
		}
	}
}
