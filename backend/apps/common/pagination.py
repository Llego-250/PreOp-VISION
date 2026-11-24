"""Standard DRF pagination enforcing maximum page sizes (SRS §8.4)."""

from __future__ import annotations

from rest_framework.pagination import PageNumberPagination


class StandardPageNumberPagination(PageNumberPagination):
    """Consistent pagination across all list APIs with enforced upper bound."""

    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100
