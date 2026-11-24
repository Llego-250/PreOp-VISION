"""Root URL configuration for PreOp Vision backend (SRS §8.3, §8.4)."""
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView

from apps.accounts.urls import admin_user_urlpatterns, auth_urlpatterns, user_urlpatterns
from apps.common.views import HealthCheckView, WorkspaceMetaView

urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("health/", HealthCheckView.as_view(), name="health-check"),
    path("api/v1/meta/", WorkspaceMetaView.as_view(), name="workspace-meta"),
    path("api/v1/auth/", include(auth_urlpatterns)),
    path("api/v1/users/", include(user_urlpatterns)),
    path("api/v1/admin/users/", include(admin_user_urlpatterns)),
    path("api/v1/schema/", SpectacularAPIView.as_view(), name="api-schema"),
    path("api/v1/docs/", SpectacularSwaggerView.as_view(url_name="api-schema"), name="api-docs"),
    path("api/v1/redoc/", SpectacularRedocView.as_view(url_name="api-schema"), name="api-redoc"),
]
