"""Risk service: approves or rejects money movements.

The transfer service calls risk.v1.RiskAssessment/Assess over gRPC on port 50051 before every
top-up and transfer. The rules themselves come from the risk-rules package, maintained by the
risk team outside this repository. FastAPI serves only the health and metrics endpoints.
"""

from concurrent import futures

import grpc
from fastapi import FastAPI
from risk_rules import Engine

from app.gen.risk.v1 import risk_pb2, risk_pb2_grpc

app = FastAPI(title="risk-service")
engine = Engine.from_bundle("/etc/risk/rules.bundle")


class RiskAssessment(risk_pb2_grpc.RiskAssessmentServicer):
    def Assess(self, request, context):
        verdict = engine.evaluate(
            customer_id=request.customer_id,
            kind=request.kind,
            amount=request.amount,
            currency=request.currency,
        )
        return risk_pb2.AssessReply(approved=verdict.approved, reason=verdict.reason or "")


@app.get("/healthz")
def health():
    return {"status": "ok"}


def serve_grpc():
    server = grpc.server(futures.ThreadPoolExecutor(max_workers=8))
    risk_pb2_grpc.add_RiskAssessmentServicer_to_server(RiskAssessment(), server)
    server.add_insecure_port("[::]:50051")
    server.start()
    return server
