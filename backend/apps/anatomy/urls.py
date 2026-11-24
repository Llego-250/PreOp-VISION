"""URL routes for anatomy catalogue (SRS §8.3) and content-admin anatomy APIs."""

from django.urls import path, re_path

from apps.anatomy.views import (
    AdminAnatomyStructureDetailView,
    AdminAnatomyStructureListCreateView,
    AdminAnatomyStructureNewVersionView,
    AdminAnatomyStructureTransitionView,
    AdminAnatomySystemListCreateView,
    AdminAnatomySystemTransitionView,
    AdminStructureRelationView,
    AnatomyStructureDetailView,
    AnatomyStructureListView,
    AnatomySystemListView,
    AnatomyTermListView,
    AnatomyTreeView,
)

anatomy_urlpatterns = [
    re_path(r"^systems/?$", AnatomySystemListView.as_view(), name="anatomy-systems"),
    re_path(r"^structures/?$", AnatomyStructureListView.as_view(), name="anatomy-structures"),
    re_path(
        r"^structures/(?P<anatomy_id>[^/]+)/?$",
        AnatomyStructureDetailView.as_view(),
        name="anatomy-structure-detail",
    ),
    re_path(r"^tree/?$", AnatomyTreeView.as_view(), name="anatomy-tree"),
    re_path(r"^terms/?$", AnatomyTermListView.as_view(), name="anatomy-terms"),
]

admin_anatomy_urlpatterns = [
    path("systems/", AdminAnatomySystemListCreateView.as_view(), name="admin-anatomy-systems"),
    path(
        "systems/<str:system_id>/transition/",
        AdminAnatomySystemTransitionView.as_view(),
        name="admin-anatomy-system-transition",
    ),
    path(
        "structures/",
        AdminAnatomyStructureListCreateView.as_view(),
        name="admin-anatomy-structures",
    ),
    path(
        "structures/<str:anatomy_id>/",
        AdminAnatomyStructureDetailView.as_view(),
        name="admin-anatomy-structure-detail",
    ),
    path(
        "structures/<str:anatomy_id>/transition/",
        AdminAnatomyStructureTransitionView.as_view(),
        name="admin-anatomy-structure-transition",
    ),
    path(
        "structures/<str:anatomy_id>/new-version/",
        AdminAnatomyStructureNewVersionView.as_view(),
        name="admin-anatomy-structure-new-version",
    ),
    path("relations/", AdminStructureRelationView.as_view(), name="admin-anatomy-relations"),
    path(
        "relations/<uuid:relation_id>/",
        AdminStructureRelationView.as_view(),
        name="admin-anatomy-relation-delete",
    ),
]
