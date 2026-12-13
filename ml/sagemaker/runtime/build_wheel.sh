#!/bin/sh
# Job không VPC: biên dịch wheel LightFM 1.17 trên đúng image production (Python 3.11, NumPy 1.26.4).
set -eu
OUT=/opt/ml/processing/output
# SageMaker gắn /tmp không cho user _apt ghi: cho apt chạy bằng root và sửa quyền /tmp.
chmod 1777 /tmp 2>/dev/null || true
APT="apt-get -o APT::Sandbox::User=root"
$APT update -qq
$APT install -y -qq --no-install-recommends gcc libc6-dev > /dev/null
pip install -q --no-cache-dir setuptools==69.5.1 wheel==0.45.1
pip wheel -q --no-cache-dir --no-build-isolation --no-deps -w "$OUT" lightfm==1.17
# Kiểm tra wheel cài được và import được trước khi upload.
pip install -q --no-index --no-deps "$OUT"/lightfm-*.whl
python -c "import lightfm, numpy; print('lightfm', lightfm.__version__, 'numpy', numpy.__version__)"
ls -l "$OUT"
