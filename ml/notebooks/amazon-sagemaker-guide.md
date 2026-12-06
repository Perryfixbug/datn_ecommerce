# Chạy notebook Amazon trên SageMaker AI Studio JupyterLab

## Phạm vi

Bản -aws được tạo từ -change, giữ logic thí nghiệm. S3 chỉ chứa raw; không có upload SQLite, notebook hoặc artifact lên S3. Các bước bên dưới do bạn tự thực hiện. Chưa chạy cell/test hoặc cài thư viện trên AWS để kiểm chứng.

## 1. S3

Tạo bucket có tên duy nhất, cùng Region với SageMaker, ví dụ ap-southeast-1. Giữ Block Public Access, Object Ownership mặc định và mã hóa SSE-S3. Nếu tổ chức bắt buộc SSE-KMS, role đọc cần kms:Decrypt và key policy cho phép role đó. Không chọn lớp lưu trữ cần restore như Glacier cho raw đang train.

Layout:

    s3://TEN-BUCKET/amazon-recommender/raw/amazon-metadata/meta_Home_and_Kitchen.json.gz
    s3://TEN-BUCKET/amazon-recommender/raw/amazon-reviews/Home_and_Kitchen_5.json.gz

Chấp nhận .json, .jsonl, .json.gz, .jsonl.gz với mỗi dòng là một JSON object; không phải JSON array hoặc ZIP. Giữ đúng tiền tố tên file. Chỉ upload một bản nén hoặc giải nén của cùng dữ liệu. Không upload behavior, QA, ABO cho notebook này.

Trên máy Windows, đăng nhập AWS CLI bằng profile của bạn (ví dụ AWS IAM Identity Center/SSO), rồi tự chạy PowerShell:

```powershell
aws sso login --profile datn
aws s3 sync 'E:\Workspace\Dai_hoc\ĐATN\Code\datn_2026_ecommerce\ml\data\raw\amazon-metadata' 's3://TEN-BUCKET/amazon-recommender/raw/amazon-metadata/' --profile datn --region ap-southeast-1
aws s3 sync 'E:\Workspace\Dai_hoc\ĐATN\Code\datn_2026_ecommerce\ml\data\raw\amazon-reviews' 's3://TEN-BUCKET/amazon-recommender/raw/amazon-reviews/' --profile datn --region ap-southeast-1
```

Profile upload cần quyền ghi S3. Execution role của SageMaker chỉ cần đọc dữ liệu này, không cần quyền ghi. Nhờ quản trị viên gắn policy sau vào đúng execution role của JupyterLab space, thay TEN-BUCKET:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:ListBucket"],
      "Resource": "arn:aws:s3:::TEN-BUCKET",
      "Condition": {
        "StringLike": {
          "s3:prefix": ["amazon-recommender/raw/*"]
        }
      }
    },
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject"],
      "Resource": "arn:aws:s3:::TEN-BUCKET/amazon-recommender/raw/*"
    }
  ]
}
```

Policy này bổ sung quyền dữ liệu, không thay thế quyền khởi chạy Studio. Với cross-account, bucket policy cũng phải cho phép role. Không điền access key vào notebook. boto3 dùng credentials của execution role.

## 2. Tạo JupyterLab space

Dùng SageMaker AI Studio JupyterLab, không phải Studio Lab, Studio Classic hay Unified Studio. Chọn private space và image Linux x86_64 có Conda. CPU là đủ cho code hiện tại vì ALS/BPR dùng CPU; LightFM đang dùng một thread. Tăng GPU không tự làm code này nhanh hơn.

Chọn RAM theo dữ liệu: raw được stream nhưng catalog, tương tác train, ma trận và mô hình vẫn cần RAM. Không có bảo đảm một cấu hình RAM cố định đủ khi nhận toàn bộ category. Volume cần chỗ cho hai SQLite, index, file building, sort tạm, environment và nhiều run artifact; để dư đáng kể so với kích thước SQLite đã quan sát trên máy bạn. Cell cấu hình in dung lượng trống, không tự tăng volume.

Thư mục /home/sagemaker-user nằm trên volume của JupyterLab space. Dừng app giữ file; **xóa space sẽ xóa volume**. Không dùng /tmp hay instance storage để lưu kết quả cần giữ. Chi phí lưu trữ vẫn có thể tiếp tục khi app đã dừng.

## 3. Kernel và thư viện

Trong terminal JupyterLab, tạo môi trường Python riêng trên volume (cần mạng tới Conda/PyPI; VPC-only cần cấu hình mạng phù hợp):

```bash
mkdir -p /home/sagemaker-user/amazon-recommender/notebooks
conda create -y -p /home/sagemaker-user/amazon-recommender/env python=3.11 pip ipykernel
/home/sagemaker-user/amazon-recommender/env/bin/python -m ipykernel install --user --name amazon-recommender --display-name 'Amazon Recommender (Python 3.11)'
```

Upload notebook -aws và hướng dẫn này qua file browser vào thư mục notebooks. Chọn kernel Amazon Recommender. Chạy cell cài đặt trước import, restart kernel rồi bỏ qua cell cài đặt trong lần Run All tiếp theo (chạy từ cell import xuống). Cell cài đặt dùng chính Python của kernel. Nếu kernel biến mất sau đổi/restart image, đăng ký lại bằng lệnh ipykernel phía trên; môi trường trên volume còn nếu space còn.

LightFM 1.17 có thể cần compiler. Nếu image thiếu gcc, chọn image có compiler hoặc tự cài vào Conda environment:

```bash
conda install -y -p /home/sagemaker-user/amazon-recommender/env -c conda-forge gcc_linux-64 gxx_linux-64
```

Cell cài đặt tìm gcc hệ thống, hoặc compiler có tên target-prefixed trong environment và đặt CC tương ứng. Nếu compiler cần activation scripts riêng của image, kích hoạt environment trong terminal rồi cài LightFM từ terminal đó. Không bỏ model LightFM khi cài lỗi; xử lý môi trường rồi tiếp tục.

NumPy được ghim 1.26.4 trong môi trường riêng để dùng LightFM 1.17; đây là khác biệt dependency so với requirements local có NumPy 2. Kết quả số có thể khác theo phiên bản/thư viện, nên cấu hình cuối lưu phiên bản thực tế. Không tuyên bố kết quả AWS giống từng bit với local.

## 4. Chạy theo thứ tự

1. Điền AWS_REGION, S3_BUCKET, RAW_PREFIX trong cell cấu hình.
2. Chạy import, cấu hình và liệt kê nguồn; kiểm tra key, kích thước và sample.
3. Chạy EDA raw. Mỗi lượt quét đọc lại S3, có thời gian mạng và phí request; cache SQLite không bỏ qua EDA.
4. Chuẩn bị review và metadata: stream xuống SQLite local theo batch. Cache hợp lệ được tái sử dụng. Không thay raw trong khi notebook đang chạy.
5. Ghép catalog, EDA sạch, chia tập, candidate và train. Mỗi model hoàn tất được đánh giá test theo logic cũ. MAX_EVAL_USERS vẫn giữ giá trị của bản nguồn; đặt None chỉ khi bạn muốn đánh giá toàn bộ.
6. Chạy cell lưu model rồi cell lưu thông tin run. Ctrl+S lưu notebook.

Không chạy hai kernel cùng ghi interim. Nếu mạng đứt hoặc kernel chết trong chuẩn bị, chạy lại từ đầu; cache đã hoàn tất vẫn dùng được nhưng bước đang dở phải đọc lại. Không có checkpoint epoch mới trong bản này.

## 5. File nằm ở đâu

    /home/sagemaker-user/amazon-recommender/
      notebooks/                  notebook và hướng dẫn
      env/                        Python environment
      interim/                    reviews.sqlite, catalog.sqlite, dữ liệu trung gian
      interim/tmp/                file sort/index tạm
      artifacts/<run-id>/          model, CSV, biểu đồ, source-manifest, run-config

Run ID tạo khi chạy cell cấu hình, nên không ghi đè run trước. SQLite được dùng chung giữa các run. Model chỉ tồn tại trong RAM cho tới khi cell lưu model hoàn tất; điểm test in ra không đồng nghĩa đã lưu model.

Các artifact model giữ đúng phạm vi bản nguồn; chưa bổ sung bộ đóng gói inference/API hoàn chỉnh. Chỉ tải joblib từ nguồn đáng tin cậy khi nạp lại.

Tải kết quả cần giữ bằng file browser. Trước khi tải/copy SQLite, chờ mọi cell ghi database hoàn tất. S3 không có bản sao dự phòng. Dừng JupyterLab app để ngừng compute; đừng xóa space nếu còn cần notebook, SQLite hoặc model. Đóng tab không dừng instance.

## Tài liệu tham khảo

- [JupyterLab và EBS](https://docs.aws.amazon.com/sagemaker/latest/dg/studio-updated-jl-user-guide.html)
- [Dừng app và xóa space](https://docs.aws.amazon.com/sagemaker/latest/dg/studio-updated-running-stop.html)
- [Execution role](https://docs.aws.amazon.com/sagemaker/latest/dg/execution-roles-and-spaces.html)
- [LightFM 1.17](https://pypi.org/project/lightfm/1.17/)
