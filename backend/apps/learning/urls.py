"""URL routes for /api/v1/users/me/* learning resources (SRS §8.3) and Educator APIs."""

from django.urls import path, re_path

from apps.learning.views import (
    EducatorLearnerCoverageView,
    EducatorRecommendationListCreateView,
    UserActivityListDeleteView,
    UserBookmarkDeleteView,
    UserBookmarkListCreateView,
    UserDashboardView,
    UserRecommendationsView,
    UserStudyNoteDetailView,
    UserStudyNoteExportView,
    UserStudyNoteListCreateView,
    UserStudyProgressListView,
    UserStudyProgressUpsertView,
    UserStudyTimeView,
)

user_learning_urlpatterns = [
    re_path(r"^me/dashboard/?$", UserDashboardView.as_view(), name="user-dashboard"),
    re_path(
        r"^me/study-progress/?$",
        UserStudyProgressListView.as_view(),
        name="user-study-progress-list",
    ),
    re_path(
        r"^me/study-progress/(?P<profile_id>[0-9a-f-]+)/?$",
        UserStudyProgressUpsertView.as_view(),
        name="user-study-progress-upsert",
    ),
    re_path(r"^me/bookmarks/?$", UserBookmarkListCreateView.as_view(), name="user-bookmarks"),
    re_path(
        r"^me/bookmarks/(?P<bookmark_id>[0-9a-f-]+)/?$",
        UserBookmarkDeleteView.as_view(),
        name="user-bookmark-delete",
    ),
    re_path(r"^me/notes/export/?$", UserStudyNoteExportView.as_view(), name="user-notes-export"),
    re_path(r"^me/notes/?$", UserStudyNoteListCreateView.as_view(), name="user-notes"),
    re_path(
        r"^me/notes/(?P<note_id>[0-9a-f-]+)/?$",
        UserStudyNoteDetailView.as_view(),
        name="user-note-detail",
    ),
    re_path(r"^me/activity/?$", UserActivityListDeleteView.as_view(), name="user-activity"),
    re_path(r"^me/study-time/?$", UserStudyTimeView.as_view(), name="user-study-time"),
    re_path(
        r"^me/recommendations/?$",
        UserRecommendationsView.as_view(),
        name="user-recommendations",
    ),
]

educator_urlpatterns = [
    path(
        "recommendations/",
        EducatorRecommendationListCreateView.as_view(),
        name="educator-recommendations",
    ),
    path(
        "learners/coverage/",
        EducatorLearnerCoverageView.as_view(),
        name="educator-learners-coverage",
    ),
]
