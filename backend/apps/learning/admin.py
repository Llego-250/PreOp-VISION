from django.contrib import admin

from apps.learning.models import Bookmark, StudyNote, StudyProgress

admin.site.register(StudyProgress)
admin.site.register(Bookmark)
admin.site.register(StudyNote)
