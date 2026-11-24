"""Serializers for ContentReview and AuditEvent admin endpoints."""

from __future__ import annotations

from rest_framework import serializers

from apps.governance.models import AuditEvent, ContentReview


class ContentReviewSerializer(serializers.ModelSerializer):
    reviewer_email = serializers.EmailField(source="reviewer.email", read_only=True, default=None)

    class Meta:
        model = ContentReview
        fields = [
            "id",
            "content_ref",
            "entity_type",
            "entity_id",
            "reviewer",
            "reviewer_email",
            "reviewer_name",
            "review_kind",
            "review_date",
            "decision",
            "notes",
            "created_at",
        ]
        read_only_fields = ["id", "reviewer", "reviewer_email", "created_at"]


class AuditEventSerializer(serializers.ModelSerializer):
    actor_email = serializers.EmailField(source="actor.email", read_only=True, default=None)

    class Meta:
        model = AuditEvent
        fields = [
            "id",
            "actor",
            "actor_email",
            "action",
            "entity_type",
            "entity_id",
            "timestamp",
            "change_summary",
        ]
        read_only_fields = fields
