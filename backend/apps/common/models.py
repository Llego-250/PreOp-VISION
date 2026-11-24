"""Reusable abstract base models for PreOp Vision apps."""

from __future__ import annotations

import uuid

from django.db import models


class TimeStampedModel(models.Model):
    """Abstract model providing UTC created/updated timestamps."""

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class UUIDTimeStampedModel(TimeStampedModel):
    """Abstract model with UUID primary key and audit timestamps."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    class Meta:
        abstract = True
