package clients

import (
	"context"

	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"

	riskv1 "gitlab.example.com/wallet/wallet-platform/transfer-service/gen/risk/v1"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/movement"
)

// Risk asks the risk service (gRPC, risk.v1.RiskAssessment) whether money may move.
// Every top-up and transfer is assessed before any money moves; refunds are not.
type Risk struct{ client riskv1.RiskAssessmentClient }

type Decision struct {
	Approved bool
	Reason   string
}

func NewRisk(addr string) *Risk {
	conn, err := grpc.NewClient(addr, grpc.WithTransportCredentials(insecure.NewCredentials()))
	if err != nil {
		panic(err)
	}
	return &Risk{client: riskv1.NewRiskAssessmentClient(conn)}
}

func (r *Risk) Assess(ctx context.Context, customerID string, m *movement.Movement) (Decision, error) {
	reply, err := r.client.Assess(ctx, &riskv1.AssessRequest{
		CustomerId: customerID,
		MovementId: m.MovementID,
		Kind:       string(m.Kind),
		Amount:     m.Amount,
		Currency:   m.Currency,
	})
	if err != nil {
		return Decision{}, err // no decision, no money movement
	}
	return Decision{Approved: reply.GetApproved(), Reason: reply.GetReason()}, nil
}
