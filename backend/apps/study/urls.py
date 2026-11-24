"""URL routes for published study profiles, guided tours, and Content Admin study APIs."""

from django.urls import path, re_path

from apps.study.views import (
    AdminGuidedTourListCreateView,
    AdminGuidedTourTransitionView,
    AdminStudyProfileListCreateView,
    AdminStudyProfileNewVersionView,
    AdminStudyProfileTransitionView,
    AdminStudySectionUpsertView,
    AdminTourStepUpsertView,
    AdminViewPresetListCreateView,
    GuidedTourDetailView,
    GuidedTourListView,
    LearningResourceListView,
    StudyProfileDetailView,
    StudyProfileListView,
)

study_urlpatterns = [
    re_path(r"^study-profiles/?$", StudyProfileListView.as_view(), name="study-profiles-list"),
    re_path(
        r"^study-profiles/(?P<profile_id>[0-9a-f-]+)/?$",
        StudyProfileDetailView.as_view(),
        name="study-profile-detail",
    ),
    re_path(r"^tours/?$", GuidedTourListView.as_view(), name="tours-list"),
    re_path(
        r"^tours/(?P<tour_id>[0-9a-f-]+)/?$",
        GuidedTourDetailView.as_view(),
        name="tour-detail",
    ),
    re_path(
        r"^learning-resources/?$",
        LearningResourceListView.as_view(),
        name="learning-resources-list",
    ),
]

admin_study_urlpatterns = [
    path(
        "study-profiles/",
        AdminStudyProfileListCreateView.as_view(),
        name="admin-study-profiles",
    ),
    path(
        "study-profiles/<uuid:profile_id>/sections/<str:section_type>/",
        AdminStudySectionUpsertView.as_view(),
        name="admin-study-section-upsert",
    ),
    path(
        "study-profiles/<uuid:profile_id>/transition/",
        AdminStudyProfileTransitionView.as_view(),
        name="admin-study-profile-transition",
    ),
    path(
        "study-profiles/<uuid:profile_id>/new-version/",
        AdminStudyProfileNewVersionView.as_view(),
        name="admin-study-profile-new-version",
    ),
    path("view-presets/", AdminViewPresetListCreateView.as_view(), name="admin-view-presets"),
    path("tours/", AdminGuidedTourListCreateView.as_view(), name="admin-tours"),
    path("tours/<uuid:tour_id>/steps/", AdminTourStepUpsertView.as_view(), name="admin-tour-steps"),
    path(
        "tours/<uuid:tour_id>/transition/",
        AdminGuidedTourTransitionView.as_view(),
        name="admin-tour-transition",
    ),
]
