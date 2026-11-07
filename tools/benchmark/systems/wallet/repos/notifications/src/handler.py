"""Sends e-mail and push messages for transferStatusChanged messages from the SNS topic."""

import json
import os

from src import mail, push

SUBJECTS = {
    "completed": "Your {kind} is complete",
    "failed": "Your {kind} did not go through",
    "rejected": "Your {kind} was rejected",
    "refunded": "Your money was refunded",
}


def handle(event, _context):
    for record in event["Records"]:
        message = json.loads(record["Sns"]["Message"])
        subject = SUBJECTS.get(message["status"])
        if subject is None:  # pending: nothing to tell yet
            continue
        text = subject.format(kind=message["kind"])
        mail.send(os.environ["MAIL_FROM"], message["movementId"], text)
        push.send(message["movementId"], text)
