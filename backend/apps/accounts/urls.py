"""URL routes for authentication, user profile, and system admin account controls."""

from django.urls import path

from apps.accounts.views import (
    AdminUserListView,
    AdminUserRolesView,
    AdminUserUnlockView,
    ChangePasswordView,
    CurrentUserProfileView,
    LoginView,
    LogoutView,
    RefreshTokenView,
    RegisterView,
)

auth_urlpatterns = [
    path("register/", RegisterView.as_view(), name="auth-register"),
    path("login/", LoginView.as_view(), name="auth-login"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    path("token/refresh/", RefreshTokenView.as_view(), name="auth-token-refresh"),
]

user_urlpatterns = [
    path("me/", CurrentUserProfileView.as_view(), name="user-me"),
    path("me/change-password/", ChangePasswordView.as_view(), name="user-change-password"),
]

admin_user_urlpatterns = [
    path("", AdminUserListView.as_view(), name="admin-users-list"),
    path("<uuid:user_id>/roles/", AdminUserRolesView.as_view(), name="admin-user-roles"),
    path("<uuid:user_id>/unlock/", AdminUserUnlockView.as_view(), name="admin-user-unlock"),
]
