from django.contrib import admin

from apps.learning.models import Bookmark, StudyNote, StudyProgress, StudyTimeEntry, UserActivity

admin.site.register(StudyProgress)
admin.site.register(Bookmark)
admin.site.register(StudyNote)
admin.site.register(UserActivity)
admin.site.register(StudyTimeEntry)
