from django.contrib import admin

from apps.anatomy.models import (
    AnatomyStructure,
    AnatomyStructureVersion,
    AnatomySystem,
    StructureRelation,
)

admin.site.register(AnatomySystem)
admin.site.register(AnatomyStructure)
admin.site.register(AnatomyStructureVersion)
admin.site.register(StructureRelation)
