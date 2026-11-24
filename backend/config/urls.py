"""Root URL configuration for PreOp Vision backend (SRS §8.3, §8.4)."""
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView

from apps.accounts.urls import admin_user_urlpatterns, auth_urlpatterns, user_urlpatterns
from apps.anatomy.urls import admin_anatomy_urlpatterns, anatomy_urlpatterns
from apps.assets.urls import admin_models_urlpatterns, models_urlpatterns
from apps.common.views import HealthCheckView, WorkspaceMetaView
from apps.governance.urls import admin_governance_urlpatterns
from apps.study.urls import (
    admin_study_urlpatterns,
    study_profile_urlpatterns,
    tour_urlpatterns,
)

urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("health/", HealthCheckView.as_view(), name="health-check"),
    path("api/v1/meta/", WorkspaceMetaView.as_view(), name="workspace-meta"),
    path("api/v1/auth/", include(auth_urlpatterns)),
    path("api/v1/users/", include(user_urlpatterns)),
    path("api/v1/anatomy/", include(anatomy_urlpatterns)),
    path("api/v1/models/", include(models_urlpatterns)),
    path("api/v1/study-profiles", include(study_profile_urlpatterns)),
    path("api/v1/study-profiles/", include(study_profile_urlpatterns)),
    path("api/v1/tours", include(tour_urlpatterns)),
    path("api/v1/tours/", include(tour_urlpatterns)),
    path("api/v1/admin/users/", include(admin_user_urlpatterns)),
    path("api/v1/admin/anatomy/", include(admin_anatomy_urlpatterns)),
    path("api/v1/admin/models/", include(admin_models_urlpatterns)),
    path("api/v1/admin/", include(admin_study_urlpatterns)),
    path("api/v1/admin/", include(admin_governance_urlpatterns)),
    path("api/v1/schema/", SpectacularAPIView.as_view(), name="api-schema"),
    path("api/v1/docs/", SpectacularSwaggerView.as_view(url_name="api-schema"), name="api-docs"),
    path("api/v1/redoc/", SpectacularRedocView.as_view(url_name="api-schema"), name="api-redoc"),
]
