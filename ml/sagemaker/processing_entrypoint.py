"""Điểm vào Processing Job; image phải cài dependencies và source từ trước."""

from furniture_recommendation.production.runner import main

if __name__ == "__main__":
    raise SystemExit(main())
