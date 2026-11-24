from django.contrib import admin

from apps.study.models import (
    EducatorRecommendation,
    GuidedTour,
    LearningResource,
    OrganStudyProfile,
    StudySection,
    TourStep,
    ViewPreset,
)

admin.site.register(OrganStudyProfile)
admin.site.register(StudySection)
admin.site.register(ViewPreset)
admin.site.register(GuidedTour)
admin.site.register(TourStep)
admin.site.register(EducatorRecommendation)
admin.site.register(LearningResource)
