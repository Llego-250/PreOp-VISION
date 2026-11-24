from django.contrib import admin

from apps.accounts.models import (
    EducatorLearnerLink,
    Permission,
    Role,
    RolePermission,
    User,
    UserRole,
)

admin.site.register(User)
admin.site.register(Role)
admin.site.register(Permission)
admin.site.register(RolePermission)
admin.site.register(UserRole)
admin.site.register(EducatorLearnerLink)
