from django.contrib import admin

from apps.governance.models import AuditEvent, ContentReview

admin.site.register(ContentReview)
admin.site.register(AuditEvent)
