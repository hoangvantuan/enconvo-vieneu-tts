<div align="center">
  <img src="assets/icon.png" width="96" alt="">
  <h1>VieNeu TTS cho Enconvo</h1>
  <p>Giọng đọc tiếng Việt tự nhiên trong <a href="https://enconvo.com">Enconvo</a>, chạy từ máy chủ <a href="https://github.com/pnnbao97/VieNeu-TTS">VieNeu-TTS</a> của chính bạn.</p>
  <p><a href="README.md">English</a> · <b>Tiếng Việt</b></p>
</div>

- **Chạy trên máy của bạn**: không cần dịch vụ đám mây, không tính phí theo lượng dùng.
- **Nghe được sớm**: câu bắt đầu phát trong khi phần còn lại vẫn đang được tạo.
- **Đủ mọi giọng trên máy chủ**, kể cả giọng bạn đã nhân bản ở đó.
- **Hợp với phần cứng**: plugin tự gửi đúng số yêu cầu mà máy chủ xử lý được cùng lúc, dù chạy CPU hay GPU.

## Yêu cầu

- Enconvo 2.5.6 trở lên trên macOS.
- Một máy chủ VieNeu-TTS v3 Turbo mà máy Mac kết nối được: ngay trên Mac, hoặc máy khác trong mạng hay VPN.
- Tùy chọn: [ffmpeg](https://ffmpeg.org) (`brew install ffmpeg`) để đổi tốc độ đọc và lưu file MP3. Không có ffmpeg thì file được lưu dạng WAV.

## Cài đặt

### 1. Chạy API giọng nói của VieNeu

Trên máy dùng để tạo giọng:

```sh
git clone https://github.com/pnnbao97/VieNeu-TTS.git
cd VieNeu-TTS
uv sync                 # Có GPU NVIDIA: uv sync --extra cuda
uv run python -m apps.openai_speech
```

Lệnh này chỉ phục vụ chính máy đó, tại `http://127.0.0.1:8000`. Để dùng từ máy khác, hãy mở ra mạng và đặt khóa:

```sh
HOST=0.0.0.0 VIENEU_API_KEY=tu-chon-mot-khoa uv run python -m apps.openai_speech
```

> [!NOTE]
> Trang web ở cổng 7860 (`vieneu-web`) là chương trình khác. Plugin cần API giọng nói ở cổng 8000.

### 2. Cài plugin

```sh
enconvo plugin install hoangvantuan/enconvo-vieneu-tts@dist
```

Hoặc trong Enconvo, mở **Plugins → Add** rồi nhập cùng địa chỉ. Hãy giữ `@dist`: nhánh này chứa plugin đã build và được cập nhật ở mỗi bản phát hành.

### 3. Chọn giọng

1. Mở **Settings → Text-to-Speech → VieNeu TTS**.
2. Nhập **Server Address**, và **API Key** nếu máy chủ có đặt khóa.
3. Chọn **Voice** rồi bấm ▶ để nghe thử.
4. Bấm **Set as Default** để dùng giọng này ở mọi nơi Enconvo đọc.

## Cập nhật

Enconvo tự kiểm tra nhánh `dist` vài giờ một lần và cài bản mới. Muốn cập nhật ngay:

```sh
enconvo plugin update vieneu_tts
```

Nội dung thay đổi nằm ở trang [Releases](https://github.com/hoangvantuan/enconvo-vieneu-tts/releases).

## Các cài đặt

| Cài đặt | Mặc định | Tác dụng |
| --- | --- | --- |
| Server Address | `http://127.0.0.1:8000` | Nơi API giọng nói đang chạy. |
| API Key | trống | `VIENEU_API_KEY` của máy chủ, nếu có. |
| Voice | Hải Đăng | Lấy từ máy chủ. Bấm làm mới sau khi thêm giọng ở đó. |
| Speech Speed | 1x | Giữ nguyên cao độ. Khác 1x thì cần ffmpeg. |
| Temperature | 0.8 | 0 đến 2. Thấp thì đều giọng, cao thì sinh động nhưng khó đoán hơn. |
| Top P | 0.95 | 0.01 đến 1. Thấp thì bám vào âm chắc chắn nhất. |
| Top K | 25 | 1 đến 1024. Số âm được cân nhắc ở mỗi bước. |
| Repetition Penalty | 1.2 | 1 đến 2. Tăng nhẹ nếu giọng bị lắp hoặc kéo dài. |
| Characters per Chunk | 256 | 64 đến 512. Độ dài mỗi đoạn khi chia văn bản dài, cắt ở cuối câu. |
| File Quality | 48 kHz | Tần số lấy mẫu của file lưu ra. Đọc trực tiếp luôn dùng 24 kHz. |

Giá trị mặc định là của chính VieNeu. Hãy đổi từng mục một rồi nghe lại; đa số người dùng không cần đổi. VieNeu cũng đọc được các dấu hiệu `[cười]`, `[thở dài]` và `[hắng giọng]` trong văn bản (thử nghiệm).

## Xử lý lỗi

| Thông báo | Cách xử lý |
| --- | --- |
| `Couldn't reach the VieNeu server` | Kiểm tra máy đã bật và API đang chạy: mở `http://<địa-chỉ>:8000/health` trong trình duyệt. Nếu gọi từ máy khác, máy chủ cần `HOST=0.0.0.0` và tường lửa phải mở cổng. |
| `has no VieNeu speech API` | Địa chỉ có thể là trang web (7860). Hãy dùng cổng của API, 8000. |
| `refused the API key` | Nhập `VIENEU_API_KEY` của máy chủ vào **API Key**. |
| `unknown voice` | Bấm làm mới cạnh **Voice** rồi chọn giọng khác. Giọng thêm qua API chỉ còn đến khi máy chủ khởi động lại. |
| Ngắt quãng giữa các câu | Máy chủ tạo giọng chậm hơn tốc độ phát. Xem bên dưới. |

**Tăng tốc máy chủ.** Theo [số đo của VieNeu](https://github.com/pnnbao97/VieNeu-TTS/blob/main/docs/streaming.md), CPU 6 nhân mất khoảng 0,6 giây để tạo 1 giây giọng nói. GPU NVIDIA làm tốt hơn khi có nhiều câu cùng lúc. Với CPU có VNNI, `VIENEU_PRECISION=int8` cũng nhanh hơn; CPU không có VNNI có thể bị méo tiếng.

## Quyền riêng tư

Plugin chỉ gửi văn bản cần đọc tới địa chỉ máy chủ bạn đặt. Với `http` thường, người ở giữa đường truyền có thể đọc được: hãy dùng mạng tin cậy, VPN như Tailscale, hoặc HTTPS. Enconvo lưu API Key ở dạng mã hóa.

## Đóng góp và giấy phép

Xem [CONTRIBUTING.md](CONTRIBUTING.md) và [SECURITY.md](SECURITY.md). Plugin dùng giấy phép [MIT](LICENSE). VieNeu-TTS là dự án riêng của Phạm Nguyễn Ngọc Bảo theo giấy phép Apache 2.0; plugin không chứa mã hay model của VieNeu và không liên kết với VieNeu hay Enconvo. Chỉ nhân bản giọng khi chủ nhân giọng nói cho phép.
