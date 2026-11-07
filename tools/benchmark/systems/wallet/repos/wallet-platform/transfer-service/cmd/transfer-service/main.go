// Command transfer-service runs top-ups, transfers and refunds from request to completion.
package main

import (
	"log/slog"
	"net/http"
	"os"
	"strings"

	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/api"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/clients"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/events"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/ledger"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/store"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil)).With("service.name", "transfer-service")

	db := store.Open(os.Getenv("WALLET_DB_URL"))
	deps := api.Deps{
		Store:    db,
		Risk:     clients.NewRisk(env("RISK_SERVICE_ADDR", "risk-service:50051")),
		Wallet:   clients.NewWallet(env("WALLET_SERVICE_ADDR", "wallet-service:9090")),
		Quotes:   clients.NewQuotes(env("FX_QUOTE_SERVICE_URL", "http://fx-quote-service:8080")),
		Provider: clients.NewProvider(os.Getenv("PROVIDER_BASE_URL"), os.Getenv("PROVIDER_API_KEY_FILE")),
		Events:   events.NewPublisher(os.Getenv("TRANSFER_STATUS_TOPIC_ARN")),
		Ledger:   ledger.NewPublisher(strings.Split(os.Getenv("LEDGER_KAFKA_BROKERS"), ",")),
		Logger:   logger,
	}
	logger.Info("listening", "port", 8080)
	if err := http.ListenAndServe(":8080", api.Routes(deps)); err != nil {
		logger.Error("stopped", "error", err)
		os.Exit(1)
	}
}

func env(name, fallback string) string {
	if value := os.Getenv(name); value != "" {
		return value
	}
	return fallback
}
