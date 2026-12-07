#!/bin/sh
# Entrypoint của Processing Job: cài gói notebook cần mà image chưa có, rồi chạy run_notebook.py.
set -eu
apt-get update -qq
apt-get install -y -qq --no-install-recommends gcc g++ > /dev/null
pip install -q --no-cache-dir matplotlib==3.9.2 setuptools==69.5.1 wheel==0.45.1 requests
pip install -q --no-cache-dir --no-build-isolation --no-use-pep517 lightfm==1.17
export MPLBACKEND=Agg
exec python -u /opt/ml/processing/input/code/run_notebook.py
