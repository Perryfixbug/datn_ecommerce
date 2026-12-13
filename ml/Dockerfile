FROM python:3.11-slim
WORKDIR /opt/program
# implicit (ALS/BPR) cần OpenMP runtime; bản slim không có libgomp.so.1 nên import lỗi.
RUN apt-get update \
  && apt-get install -y --no-install-recommends libgomp1 \
  && rm -rf /var/lib/apt/lists/*
COPY ml/sagemaker/requirements-processing.txt /opt/program/requirements.txt
# LightFM 1.17 chỉ có source, cần compiler C và build trên NumPy 1.26 đã pin (model weighted_hybrid
# dùng nền lightfm_warp). Gỡ compiler ngay trong cùng layer để image không giữ bộ build.
RUN apt-get update \
  && apt-get install -y --no-install-recommends gcc libc6-dev \
  && pip install --no-cache-dir -r /opt/program/requirements.txt \
  && pip install --no-cache-dir setuptools==69.5.1 wheel==0.45.1 \
  && pip install --no-cache-dir --no-build-isolation lightfm==1.17 \
  && python -c "import lightfm, implicit" \
  && apt-get purge -y --auto-remove gcc libc6-dev \
  && rm -rf /var/lib/apt/lists/*
COPY ml/src/furniture_recommendation /opt/program/ml/src/furniture_recommendation
COPY ml/sagemaker/processing_entrypoint.py /opt/program/ml/sagemaker/processing_entrypoint.py
COPY ml/global-bundle.pem /opt/program/certs/global-bundle.pem
ENV PYTHONPATH=/opt/program/ml/src
