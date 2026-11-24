from django.contrib import admin

from apps.assets.models import ModelAsset, ModelComponent, VisibilityGroup

admin.site.register(ModelAsset)
admin.site.register(ModelComponent)
admin.site.register(VisibilityGroup)
