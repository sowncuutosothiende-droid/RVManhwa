# Thiên Tông Truyện — website đọc & đăng truyện tranh

Website đọc **manga / manhua / manhwa**: ai cũng có thể đăng ký, đăng truyện và đăng chương. Có bán chương bằng xu, và trang quản trị đầy đủ cho admin.

Công nghệ: Node.js (>= 22.13) + Express + SQLite có sẵn trong Node (`node:sqlite`) + sharp (xử lý ảnh, không bắt buộc). Không cần cài database riêng.

## Tính năng

**Người đọc**
- Trang chủ: xem nhiều, mới cập nhật, truyện mới. Có trang duyệt truyện lọc theo loại, thể loại, tình trạng và sắp xếp.
- Tìm kiếm không cần gõ dấu ("thien tong" vẫn ra "Thiên Tông Ký").
- Trình đọc cuộn dọc, ảnh lazy-load. Chuyển chương bằng phím ← → hoặc ô chọn chương. Thanh điều hướng tự ẩn khi cuộn.
- Theo dõi truyện (tủ truyện), lịch sử đọc với nút "Đọc tiếp", bình luận theo truyện và theo chương.
- Báo cáo vi phạm cho truyện, chương và bình luận.
- Đăng ký, đăng nhập, đổi mật khẩu.

**Người đăng truyện**
- Tạo truyện với ảnh bìa, thể loại, giới thiệu. Sửa và xoá được.
- Đăng chương bằng cách kéo thả nhiều ảnh. Ảnh tự sắp theo tên file (1, 2, … 10) và có thanh tiến trình khi tải lên.
- Đặt giá chương bằng xu (0 = miễn phí). Mỗi lần có người mua, người đăng nhận một phần xu (mặc định 70%).
- Sửa, ẩn hoặc xoá chương. Chương đã có người mua thì người đăng chỉ ẩn được, không xoá được.

**Mua chương / xu**
- Người đọc tạo yêu cầu nạp xu và nhận mã chuyển khoản, ví dụ `TT12ABCD`.
- Admin đối chiếu sao kê ngân hàng rồi bấm **Duyệt** để cộng xu.
- Mua chương là giao dịch trọn vẹn: không thể trừ xu hai lần hay cộng trùng.
- Ảnh của chương trả phí được kiểm tra quyền trước khi gửi, nên có lộ link ảnh thì người chưa mua vẫn không xem được.

**Admin** (`/admin`)
- **Bảo trì**: bật/tắt bằng một nút và sửa được dòng thông báo. Khi bật, chỉ admin dùng được website.
- **Thành viên**: khoá tài khoản (1/3/7/30 ngày hoặc vĩnh viễn, kèm lý do), mở khoá, cộng/trừ xu, cấp/bỏ quyền admin, đăng xuất khỏi mọi thiết bị, đặt lại mật khẩu.
- **Truyện**: duyệt truyện mới (nếu bật chế độ duyệt), ẩn/hiện, sửa, xoá.
- **Nạp xu**: duyệt hoặc từ chối yêu cầu nạp.
- **Báo cáo** và **Bình luận**: xử lý báo cáo vi phạm, xoá bình luận.
- **Cài đặt**: tên website, thông báo đầu trang, mở/đóng đăng ký, mở/đóng đăng truyện, tỉ giá xu, % chia cho người đăng, giá chương tối đa, thông tin ngân hàng.
- **Hiệu năng / chống lag**:
  - Theo dõi độ trễ xử lý, RAM, thời gian phản hồi, lượt truy cập theo phút, các request chậm nhất, dung lượng ảnh, database và ổ đĩa.
  - Nút sửa lag: xoá cache, tối ưu database, dọn phiên hết hạn, dọn file rác.
- **Nhật ký**: ghi lại mọi thao tác của admin.

**Chống lag có sẵn**
- Ảnh tải lên được tự nén sang WebP và thu nhỏ về chiều ngang 1000px.
- Dải manhwa dài được tự cắt thành nhiều đoạn, giúp trang mở nhanh hơn nhiều.
- Trang chủ và danh sách được cache trong RAM, ảnh được cache trên trình duyệt (bìa 30 ngày).
- Bật nén gzip, SQLite chạy chế độ WAL kèm index.
- Giới hạn tần suất request theo IP và theo tài khoản để chống spam và flood.

**Bảo mật**
- Mật khẩu băm bằng scrypt. Cookie phiên đăng nhập là HttpOnly và SameSite.
- Chống CSRF, có header CSP và nosniff.
- Đăng nhập sai 5 lần thì tài khoản bị khoá 5 phút.

## Chạy thử trên máy

```bash
npm install
npm start          # mở http://localhost:3000
npm test           # kiểm thử toàn bộ luồng (tự tạo dữ liệu tạm)
```

**Tài khoản đăng ký đầu tiên sẽ tự thành admin.** Hãy đăng ký tài khoản của bạn ngay sau khi deploy.

## Chạy trên máy của bạn (dữ liệu lưu ngay trên máy)

1. Cài **Node.js bản LTS (22 trở lên)** tại https://nodejs.org.
2. Tải code về (nút **Code → Download ZIP** trên GitHub) và giải nén.
3. **Windows**: bấm đúp `chay-web.bat`. **Linux / macOS / Android (Termux)**: chạy `./chay-web.sh`.
4. Mở http://localhost:3000 và **đăng ký ngay**: tài khoản đầu tiên là admin.

Mọi dữ liệu (database `app.db`, ảnh bìa, ảnh chương) nằm trong thư mục **`data`** cạnh code. Muốn sao lưu thì chép thư mục đó đi là xong.

### Nút "Lưu dữ liệu" (Admin → Cài đặt & bảo trì)

- **BẬT** (mặc định): tắt máy, mở lại vẫn còn đủ.
- **TẮT**: từ lần khởi động lại tiếp theo, server **xoá sạch** truyện, chương, ảnh, bình luận, xu và mọi tài khoản thành viên. Mỗi lần khởi động là một website trắng.
  - Chỉ giữ lại tài khoản admin và phần cài đặt, để người lạ không chiếm được quyền admin.
  - Khi đang tắt, đầu trang admin có dải cảnh báo màu cam.
- **Xoá sạch dữ liệu ngay**: xoá hết ngay lập tức, không cần khởi động lại. Phải gõ `XOA` để xác nhận.

Không khôi phục được dữ liệu đã xoá.

### Trỏ tên miền về máy của bạn

Máy phải **bật 24/24** và mạng nhà phải có **IP công khai**.

1. **Kiểm tra IP:** vào trang quản lý modem (thường là 192.168.1.1) xem **WAN IP**, rồi so với IP hiện ở https://api.ipify.org.
   - Hai số giống nhau là được.
   - Khác nhau thì nhà mạng đang dùng IP chung (CGNAT). Gọi tổng đài (Viettel/FPT/VNPT) xin **IP tĩnh hoặc IP public**.
2. **Mở cổng (Port Forwarding)** trên modem: chuyển cổng **80** và **443** về IP nội bộ của máy chạy web, ví dụ `192.168.1.10`.
3. **Yunamo → quản lý `thientong.loc.cc` → DNS:** thêm bản ghi **A**, Tên `@`, Giá trị = IP công khai ở bước 1.
4. **Cài HTTPS:** tải **Caddy** tại https://caddyserver.com/download và đặt cạnh file `Caddyfile` có sẵn trong code. Trong thư mục đó chạy:
   ```
   caddy run
   ```
   Caddy tự lấy chứng chỉ HTTPS miễn phí và chuyển khách vào web ở cổng 3000.
5. Mở https://thientong.loc.cc.

Lưu ý:
- Nếu IP nhà mạng thay đổi (IP động), phải sửa lại bản ghi A trên Yunamo.
- Nhớ cho phép cổng 80/443 trong Windows Firewall.

## Chạy trên điện thoại Android (Termux)

1. Cài **Termux** từ **F-Droid** (https://f-droid.org/packages/com.termux/). Bản trên CH Play đã cũ, không dùng được.
2. Mở Termux, gõ lần lượt:
   ```
   pkg update -y && pkg install -y nodejs-lts git
   node -v
   ```
   `node -v` phải từ **22.13** trở lên. Nếu thấp hơn, chạy `pkg install -y nodejs`.
3. Tải code và chạy:
   ```
   git clone https://github.com/sowncuutosothiende-droid/RVManhwa
   cd RVManhwa
   ./chay-web.sh
   ```
   Thư viện nén ảnh `sharp` thường không cài được trên Android. Khi đó web **tự chuyển sang lưu ảnh gốc** (không nén) và vẫn chạy bình thường.
4. Mở trình duyệt trên điện thoại, vào http://localhost:3000 và đăng ký ngay để thành admin.
5. Giữ cho web không bị tắt:
   - Chạy `termux-wake-lock` trong Termux.
   - Vào Cài đặt Android → Ứng dụng → Termux → Pin → **Không hạn chế**.
   - Cắm sạc, để điện thoại dùng **WiFi nhà** (mạng 4G không trỏ tên miền vào được).

Lần sau mở Termux, chỉ cần `cd RVManhwa && ./chay-web.sh`. Cập nhật code mới bằng `git pull`.

**Trỏ tên miền về điện thoại:**
- Làm như phần "Trỏ tên miền" ở trên, nhưng Termux không mở được cổng 80/443.
- Trên modem, chuyển cổng **80 → 8080** và **443 → 8443** về IP của điện thoại. Nên đặt IP cố định cho điện thoại trong modem (DHCP reservation).
- Chạy thêm một phiên Termux (vuốt từ cạnh trái → New session):
  ```
  pkg install -y caddy
  cd RVManhwa && caddy run --config Caddyfile.android
  ```

## Thuê host riêng chạy Node

Web này cần một máy chủ chạy được **Node.js 22.13+** liên tục và có **ổ đĩa lưu lâu dài**. Các lựa chọn:

| Loại | Giá tham khảo | Ghi chú |
|---|---|---|
| **VPS** (Vietnix, AZDIGI, Tino, DigitalOcean, Vultr...) | ~50–150k đ/tháng | Khuyên dùng. Toàn quyền, ổ đĩa riêng. Cài Node + Caddy, trỏ bản ghi A về IP VPS là xong |
| **Oracle Cloud Free Tier** | Miễn phí | Máy ảo miễn phí vĩnh viễn, cấu hình khá. Đăng ký cần thẻ Visa/Mastercard để xác minh |
| **Render / Railway / Fly.io** | ~7 USD/tháng trở lên | Dễ deploy từ GitHub. Phải mua thêm ổ đĩa, gói miễn phí mất dữ liệu khi khởi động lại |
| **Hosting cPanel có "Setup Node.js App"** | Rẻ | Chỉ dùng được nếu có Node **22.13+**. Nhiều nơi mới có Node 18/20, khi đó web **không chạy**. Hỏi nhà cung cấp trước khi mua |

Cài trên VPS Ubuntu (đăng nhập SSH):
```
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs git caddy
git clone https://github.com/sowncuutosothiende-droid/RVManhwa && cd RVManhwa && npm install --omit=dev
sudo npm install -g pm2 && pm2 start npm --name truyen -- start && pm2 save && pm2 startup
sudo cp Caddyfile /etc/caddy/Caddyfile && sudo systemctl restart caddy
```
Cuối cùng, trên Yunamo thêm bản ghi **A** `@` trỏ về IP của VPS.

## Biến môi trường

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `PORT` | 3000 | Cổng chạy (Render tự đặt) |
| `DATA_DIR` | `./data` | Thư mục chứa database + ảnh. **Phải là ổ đĩa lưu lâu dài** |
| `ADMIN_USERS` | (trống) | Danh sách tên được ép làm admin khi khởi động, ví dụ `sown,abc` |
| `RATE_PER_MIN` | 600 | Số request tối đa mỗi IP mỗi phút |

## Deploy lên Render

1. Tạo **New + → Web Service** và chọn repo `RVManhwa`.
2. Điền các mục sau:
   - **Runtime**: Node, **Region**: Singapore
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/healthz`
3. Chọn gói **Starter** và gắn thêm ổ đĩa:
   - **Disks → Add Disk**, Mount Path `/var/data`, dung lượng tuỳ số ảnh (ảnh đã nén WebP, 10 GB đủ cho rất nhiều chương).
   - Thêm biến môi trường `DATA_DIR=/var/data`.
   - Gói Free không có ổ đĩa lâu dài: mỗi lần khởi động lại sẽ **mất hết truyện và tài khoản**.
4. Deploy xong, mở trang web và **đăng ký ngay để thành admin**.
5. Vào **Admin → Cài đặt** để điền thông tin ngân hàng cho trang nạp xu.

### Trỏ tên miền

Vào Render, mở **Settings → Custom Domains** và thêm tên miền. Sau đó tạo bản ghi DNS bên Yunamo theo đúng giá trị Render hiển thị (CNAME về `xxx.onrender.com`, hoặc bản ghi A). Render tự cấp HTTPS miễn phí.

## Lưu ý

- Nạp xu đang dùng cách **chuyển khoản rồi admin duyệt tay**. Muốn tự động cộng xu (VNPay, MoMo, PayOS…) thì cần đăng ký tài khoản merchant với cổng thanh toán rồi tích hợp thêm.
- Nhớ sao lưu thư mục `DATA_DIR` định kỳ (database `app.db` + ảnh).
- Nội dung do thành viên đăng. Admin nên bật chế độ duyệt truyện và xử lý báo cáo vi phạm bản quyền thường xuyên.
