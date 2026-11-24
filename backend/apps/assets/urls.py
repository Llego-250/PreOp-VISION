"""URL routes for 3D model manifests (SRS §8.3) and Content Admin asset intake."""

from django.urls import path, re_path

from apps.assets.views import (
    AdminModelAssetListCreateView,
    AdminModelClinicalReviewView,
    AdminModelManifestUploadView,
    AdminModelManualTestView,
    AdminModelPublishView,
    ModelManifestView,
    ModelMeshResolveView,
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
        ModelMeshResolveView.as_view(),
        name="model-resolve-mesh",
    ),
]

admin_models_urlpatterns = [
    path("", AdminModelAssetListCreateView.as_view(), name="admin-models-list"),
    path(
        "<uuid:asset_id>/manifest/",
        AdminModelManifestUploadView.as_view(),
        name="admin-model-manifest",
    ),
    path(
        "<uuid:asset_id>/clinical-review/",
        AdminModelClinicalReviewView.as_view(),
        name="admin-model-clinical-review",
    ),
    path(
        "<uuid:asset_id>/manual-test/",
        AdminModelManualTestView.as_view(),
        name="admin-model-manual-test",
    ),
    path(
        "<uuid:asset_id>/publish/",
        AdminModelPublishView.as_view(),
        name="admin-model-publish",
    ),
]
