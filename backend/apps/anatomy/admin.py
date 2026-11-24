from django.contrib import admin

from apps.anatomy.models import (
    AnatomyStructure,
    AnatomyStructureVersion,
    AnatomySystem,
    AnatomyTerm,
    StructureRelation,
)

admin.site.register(AnatomySystem)
admin.site.register(AnatomyStructure)
admin.site.register(AnatomyStructureVersion)
admin.site.register(StructureRelation)
admin.site.register(AnatomyTerm)
