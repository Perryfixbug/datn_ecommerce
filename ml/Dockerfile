FROM python:3.11-slim
WORKDIR /opt/program
# implicit (ALS/BPR) cần OpenMP runtime; bản slim không có libgomp.so.1 nên import lỗi.
RUN apt-get update \
  && apt-get install -y --no-install-recommends libgomp1 \
  && rm -rf /var/lib/apt/lists/*
COPY ml/sagemaker/requirements-processing.txt /opt/program/requirements.txt
RUN pip install --no-cache-dir -r /opt/program/requirements.txt
COPY ml/src/furniture_recommendation /opt/program/ml/src/furniture_recommendation
COPY ml/sagemaker/processing_entrypoint.py /opt/program/ml/sagemaker/processing_entrypoint.py
COPY ml/global-bundle.pem /opt/program/certs/global-bundle.pem
ENV PYTHONPATH=/opt/program/ml/src
