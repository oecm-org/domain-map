// Package events announces every status change of a movement on the transfer status topic
// (Amazon SNS). The notification function subscribes to it.
package events

import (
	"context"
	"encoding/json"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/sns"

	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/movement"
)

type Publisher struct {
	client   *sns.Client
	topicARN string
}

func NewPublisher(topicARN string) *Publisher {
	cfg, err := config.LoadDefaultConfig(context.Background())
	if err != nil {
		panic(err)
	}
	return &Publisher{client: sns.NewFromConfig(cfg), topicARN: topicARN}
}

// StatusChanged publishes a transferStatusChanged message (api/transfer-events.asyncapi.yaml).
func (p *Publisher) StatusChanged(ctx context.Context, m *movement.Movement) {
	body, _ := json.Marshal(map[string]any{
		"movementId": m.MovementID,
		"kind":       m.Kind,
		"status":     m.Status,
		"amount":     m.Amount,
		"currency":   m.Currency,
		"occurredAt": time.Now().UTC().Format(time.RFC3339),
	})
	_, _ = p.client.Publish(ctx, &sns.PublishInput{
		TopicArn: aws.String(p.topicARN),
		Message:  aws.String(string(body)),
	})
}
