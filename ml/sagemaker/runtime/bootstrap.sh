#!/bin/sh
# Entrypoint job train khi dùng image có sẵn: cài LightFM từ wheel trong S3 input (không cần internet
# trong VPC) và chạy source mới đi kèm, ưu tiên hơn source cũ trong image.
set -eu
CODE=/opt/ml/processing/input/code
pip install -q --no-index --no-deps --find-links "$CODE/wheels" lightfm==1.17
export PYTHONPATH="$CODE/src:${PYTHONPATH:-}"
exec python -m furniture_recommendation.production.runner "$@"
