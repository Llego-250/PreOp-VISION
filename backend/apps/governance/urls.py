"""URL routes for governance review and audit admin APIs."""

from django.urls import path

from apps.governance.views import AdminAuditEventListView, AdminContentReviewListCreateView

admin_governance_urlpatterns = [
    path("audit-events/", AdminAuditEventListView.as_view(), name="admin-audit-events"),
    path("reviews/", AdminContentReviewListCreateView.as_view(), name="admin-reviews"),
]
