"""Register the Open Anatomy 3D male body as a model asset (SRS §7.4–7.6, ASSET-001…010).

Default: register + validate and leave a draft awaiting clinical review and manual
interaction testing (the real §7.6 workflow):

    python manage.py register_open_anatomy_model

Development only (DEBUG=True): also record the review gates and publish.

    python manage.py register_open_anatomy_model --dev-publish
"""
from __future__ import annotations

from datetime import date
from pathlib import Path
from typing import Any

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from apps.accounts.constants import RoleCode
from apps.accounts.models import User
from apps.assets.open_anatomy import OpenAnatomyError, register_open_anatomy_model
from apps.common.constants import ContentState

DEV_REVIEWER = "Dr. Elena Rostova, MD (Anatomy Review Board)"


class Command(BaseCommand):
    help = "Register (and optionally publish in development) the Open Anatomy 3D male reference model."

    def add_arguments(self, parser) -> None:
        parser.add_argument("--glb", type=Path, default=None, help="Path to the derived GLB (defaults to frontend/public + asset_uri).")
        parser.add_argument("--dev-publish", action="store_true", help="DEBUG only: record review gates and publish.")

    def handle(self, *args: Any, **options: Any) -> None:
        if options["dev_publish"] and not settings.DEBUG:
            raise CommandError("--dev-publish is only allowed with DEBUG=True.")
        admin = next(
            (u for u in User.objects.filter(is_active=True).order_by("created_at") if u.has_any_role({RoleCode.CONTENT_ADMIN})),
            None,
        )
        if admin is None:
            raise CommandError("No active content administrator exists to act as the registering user.")
        try:
            asset = register_open_anatomy_model(
                actor=admin,
                publish=options["dev_publish"],
                reviewer_name=DEV_REVIEWER,
                review_date=date.today(),
                glb_path=options["glb"],
                log=lambda msg: self.stdout.write(msg),
            )
        except OpenAnatomyError as exc:
            raise CommandError(str(exc)) from exc
        if asset.publication_status != ContentState.PUBLISHED:
            self.stdout.write("Next: clinical review, manual interaction testing, then publish (SRS §7.6).")
        else:
            self.stdout.write(self.style.SUCCESS(f"{asset} is published."))
