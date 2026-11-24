"""URL routes for 3D model manifests (SRS §8.3) and admin asset intake."""
from django.urls import path, re_path

from apps.assets.views import (
    AdminModelAssetListCreateView,
    AdminModelAttachManifestView,
    AdminModelClinicalApproveView,
    AdminModelManualQAView,
    AdminModelPublishView,
    ModelManifestView,
    ModelResolveMeshView,
    PublishedModelListView,
)

models_urlpatterns = [
    re_path(r"^$", PublishedModelListView.as_view(), name="models-list"),
    re_path(
        r"^(?P<model_id>[^/]+)/manifest/?$",
        ModelManifestView.as_view(),
        name="model-manifest",
    ),
    re_path(
        r"^(?P<model_id>[^/]+)/resolve-mesh/?$",
        ModelResolveMeshView.as_view(),
        name="model-resolve-mesh",
    ),
]

admin_models_urlpatterns = [
    path("", AdminModelAssetListCreateView.as_view(), name="admin-models-list"),
    path(
        "<uuid:asset_id>/manifest/",
        AdminModelAttachManifestView.as_view(),
        name="admin-model-manifest",
    ),
    path(
        "<uuid:asset_id>/clinical-approve/",
        AdminModelClinicalApproveView.as_view(),
        name="admin-model-clinical-approve",
    ),
    path(
        "<uuid:asset_id>/manual-qa/",
        AdminModelManualQAView.as_view(),
        name="admin-model-manual-qa",
    ),
    path(
        "<uuid:asset_id>/publish/",
        AdminModelPublishView.as_view(),
        name="admin-model-publish",
    ),
]
