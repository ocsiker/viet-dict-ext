# VimDict – Tài liệu kỹ thuật và hướng dẫn backup

Dec 16, 2026 · @Thang Huynh Quang

## Tổng quan

VimDict là extension Manifest V3 cho Vivaldi và Chrome (từ Chrome 110), mở hộp tra từ bằng phím tắt và điều khiển hoàn toàn bằng phím kiểu Vim. Phiên bản hiện tại là 1.0.0, thư mục gốc `viet-dict-ext`, không có bước build: sửa file rồi tải lại extension là chạy.

Hộp tra từ có ba tab, tra song song cùng lúc:

- **Anh–Việt:** thử lần lượt vdict.com, Cồ Việt (mục Lạc Việt), Soha, vtudien và vi.wiktionary cho đến khi có kết quả. Việt→Anh dùng ba nguồn đầu.
- **Longman:** định nghĩa, phiên âm, ví dụ từ ldoceonline.com.
- **Đồng nghĩa:** SYN/OPP theo từng nghĩa, hộp Thesaurus, Collocations và Word family, đọc từ chính trang Longman.

Ngoài ra có thanh IPA kèm phát âm Mỹ/Anh (`p`/`P`) và sổ từ vựng riêng (`m` lưu, `e` ghi chú, `E` mở sổ, xuất Markdown/CSV/Anki/JSON).

Trạng thái kiểm chứng: toàn bộ phím Vim, sổ từ vựng, chuyển tab và lấy lại focus đã chạy thử trong Chromium. Các bộ đọc HTML của vdict.com, Longman và các trang dự phòng chỉ thử trên trang giả lập tự viết, vì môi trường phát triển không truy cập được các trang đó. Chi tiết ở mục Lỗi đã biết.

## Cài đặt, cập nhật và backup

Backup đầy đủ gồm hai phần: thư mục mã nguồn và file JSON xuất từ sổ từ vựng. Sổ từ vựng nằm trong bộ nhớ của trình duyệt, không nằm trong thư mục mã nguồn.

### Cài lần đầu

1. Giải nén `viet-dict-ext.zip` ra một thư mục cố định (thư mục chứa `manifest.json`).
2. Mở `vivaldi://extensions` (hoặc `chrome://extensions`), bật Developer mode.
3. Chọn Load unpacked và trỏ tới thư mục đó. Trình duyệt sẽ xin quyền truy cập các trang từ điển.

### Cập nhật sau khi sửa mã

1. Ghi đè file vào cùng thư mục (hoặc giải nén bản zip mới đè lên).
2. Bấm nút tải lại trên thẻ extension ở trang extensions.
3. Tải lại các tab đang mở: hộp tra từ đã chèn vào tab cũ vẫn chạy mã cũ.

### Phím tắt

| Phím | Tác dụng | Ghi chú |
| --- | --- | --- |
| Alt+Z | Mở / đóng hộp tra từ trên trang đang xem | Tự điền chữ đang bôi đen; nếu hộp đang mở mà mất focus thì chỉ lấy lại focus |
| Alt+Shift+Z | Mở cửa sổ popup riêng | Khai báo `_execute_action`, xử lý bởi `action.onClicked` |

Đổi phím tại `vivaldi://extensions/shortcuts`. Phím tắt chỉ hoạt động khi Vivaldi đang được focus; extension không bắt được phím khi bạn đang ở ứng dụng khác.

### Backup

| Cần giữ | Nằm ở đâu | Cách backup |
| --- | --- | --- |
| Mã nguồn | Thư mục `viet-dict-ext` | Nén thành zip hoặc đẩy lên git; không cần thư mục `_metadata` |
| Sổ từ vựng | `chrome.storage.local`, khóa `vocab` | Mở sổ từ (phím `E`), bấm JSON (sao lưu); nhập lại bằng nút Nhập JSON |
| Danh sách nguồn từ điển đã chỉnh | `chrome.storage.local`, khóa `srcEn`, `srcVi` | Sao chép tay hai ô trong trang Options; không có nút xuất |
| Cài đặt tự phát âm | `chrome.storage.local`, khóa `autoplay` | Bật lại trong Options |

Lưu ý quan trọng: extension tải bằng Load unpacked có ID phụ thuộc đường dẫn thư mục. Đổi đường dẫn, chuyển máy hoặc gỡ rồi cài lại sẽ cho ID mới và dữ liệu sổ từ cũ không tự đi theo. Luôn xuất JSON trước khi làm các việc đó, và xoá dữ liệu duyệt web cũng có thể xóa sổ từ.

## Cấu trúc thư mục

Mã gồm khoảng 1.550 dòng, trong đó `providers.js` (nguồn tra cứu) và `ui.js` (giao diện và phím Vim) chiếm hơn nửa. Thư mục `_metadata` do trình duyệt tạo ra, có thể bỏ qua khi backup.

| File | Dòng | Vai trò |
| --- | --- | --- |
| `manifest.json` | 41 | Khai báo extension: quyền, phím tắt, nguồn được phép truy cập, quy tắc header |
| `background.js` | 122 | Service worker: nhận phím tắt, chèn hộp tra từ vào trang, mở cửa sổ dự phòng |
| `ui.html`, `ui.css` | 55, 78 | Khung hộp tra từ: ô nhập, tab, thanh IPA, danh sách kết quả, khung ghi chú, bảng trợ giúp |
| `ui.js` | 479 | Trạng thái, chế độ INSERT/NORMAL/NOTE, xử lý phím, hiển thị, phát âm, lưu từ |
| `providers.js` | 448 | Mọi nguồn tra cứu và bộ đọc HTML; hàm `lookup(id, q)` là cửa vào duy nhất |
| `vocab.js` | 37 | Lớp lưu trữ sổ từ vựng trên `chrome.storage.local` |
| `vocab.html`, `vocab.css`, `vocab-page.js` | 35, 25, 141 | Trang sổ từ vựng: lọc, sửa, xóa, xuất, nhập |
| `options.html`, `options.js` | 38, 38 | Trang cài đặt: tự phát âm, danh sách nguồn Anh–Việt và Việt–Anh |
| `rules.json` | 16 | Quy tắc declarativeNetRequest: gửi Referer của Longman khi tải file âm thanh |
| `icons/` | — | Biểu tượng 16, 48, 128 px |

## Luồng hoạt động

Một lần tra từ đi qua bốn lớp: phím tắt, việc chèn hộp vào trang, giao diện `ui.js` và các nguồn trong `providers.js`. Sơ đồ dưới đây cho thấy mỗi file nằm ở lớp nào.

*Diagram: Phím tắt mở iframe; ui.js gọi providers.js tra ba nguồn song song (luồng hoạt động · 11 khối, 4 lớp)*

Phím tắt chạy `toggleOverlay` trong tab; nếu trang chặn iframe hoặc là trang `vivaldi://`, `background.js` mở `ui.html` trong cửa sổ popup. Mọi lần tra đi qua `lookup` của `providers.js`; ba tab chạy song song, riêng tab Đồng nghĩa dùng lại trang Longman đã tải. Thanh IPA lấy dữ liệu riêng qua `getPron` và dữ liệu từ Longman.

## Bảng phím Vim

Hộp tra từ có ba chế độ: INSERT (gõ từ), NORMAL (duyệt kết quả) và NOTE (sửa ghi chú cho sổ từ). Khi mở, hộp ở INSERT; nếu có chữ đang bôi đen thì tự tra và vào thẳng NORMAL. Tiền tố `vi:` hoặc `en:` trước từ khóa ép chiều tra; nếu không, dấu tiếng Việt trong từ quyết định chiều Việt→Anh.

### INSERT

| Phím | Tác dụng |
| --- | --- |
| Enter | Tra từ rồi sang NORMAL |
| Esc hoặc Ctrl-\[ | Sang NORMAL nếu đã có kết quả; nếu chưa có thì đóng hộp |

### NORMAL

| Phím | Tác dụng |
| --- | --- |
| `j` `k` (hoặc mũi tên lên/xuống) | Mục kế / trước; có số đứng trước thì lặp, ví dụ `5j` |
| `Ctrl-d` `Ctrl-u` | Cuộn nửa trang xuống / lên |
| `Ctrl-f` `Ctrl-b` | Cuộn một trang xuống / lên |
| `gg` `G` | Đầu / cuối danh sách |
| `h` `l`, `gT` `gt`, `Tab` | Chuyển tab nguồn (`Shift-Tab` đi ngược) |
| `/` `i` `a` | Quay lại INSERT để nhập từ mới |
| `I` | Xóa ô nhập rồi vào INSERT |
| `Enter` | Tra từ gợi ý đang chọn (mục dạng gợi ý của Longman) |
| `r` | Tra lại |
| `o` | Mở trang nguồn của tab hiện tại trong tab mới |
| `yy` `yw` `ya` | Copy mục đang chọn / từ khóa / toàn bộ tab |
| `p` `P` | Phát âm giọng Mỹ / giọng Anh |
| `m` | Lưu từ vào sổ (kèm nghĩa đang chọn nếu con trỏ ở một nghĩa) |
| `e` | Mở khung ghi chú / ví dụ cho từ |
| `E` | Mở trang sổ từ vựng |
| `?` | Bật / tắt bảng trợ giúp |
| `q`, Esc, `Ctrl-[` | Đóng hộp (nếu bảng trợ giúp đang mở thì chỉ đóng bảng đó) |

### NOTE

| Phím | Tác dụng |
| --- | --- |
| Ctrl-Enter | Lưu rồi quay về NORMAL |
| Esc | Hủy rồi quay về NORMAL |
| Tab | Sang ô kế (nghĩa, ví dụ, ghi chú) |

Mỗi dòng trong ô nghĩa và ô ví dụ là một mục riêng. Các phím đôi như `gg`, `yy` chờ phím thứ hai trong 1,2 giây; chữ số đứng đầu là bộ đếm.

## Các nguồn tra cứu

Extension không có dữ liệu từ điển nạp sẵn: mỗi lần tra, trang đọc HTML của các trang web rồi tách nội dung. Tên phần tử HTML của các trang đều là phỏng đoán từ trí nhớ, chưa kiểm chứng trên trang thật; khi một trang đổi giao diện thì bộ đọc tương ứng là nơi sửa đầu tiên.

### Tab Anh–Việt (`viDict`)

Thử lần lượt từng mẫu URL trong danh sách, nguồn nào trả được từ hai mục trở lên thì dừng. Đầu kết quả có dòng "Nguồn: tên-miền". Nếu mọi nguồn đều lỗi thì hiện lỗi kèm tên từng trang.

| Thứ tự | Nguồn | Anh→Việt | Việt→Anh |
| --- | --- | --- | --- |
| 1 | vdict.com | `vdict.com/{q},1,0,0.html` | `vdict.com/{q},2,0,0.html` |
| 2 | Cồ Việt (mục Lạc Việt) | `tratu.coviet.vn/hoc-tieng-anh/tu-dien/lac-viet/A-V/{q}.html` | `.../lac-viet/V-A/{q}.html` |
| 3 | Soha | `tratu.soha.vn/dict/en_vn/{q}` | `tratu.soha.vn/dict/vn_en/{q_}` |
| 4 | vtudien | `vtudien.com/anh-viet/dictionary/nghia-cua-tu-{q}` | `vtudien.com/viet-anh/...` |
| 5 | vi.wiktionary (API MediaWiki) | `.../w/api.php?action=parse&page={q}...` | không dùng |

`{q}` là từ đã mã hóa URL, `{q_}` giống `{q}` nhưng khoảng trắng thành dấu gạch dưới. Danh sách sửa được trong trang Options, mỗi dòng một nguồn; lưu là trình duyệt sẽ hỏi cấp quyền cho tên miền mới. Người dùng cài từ bản cũ được chèn vdict.com lên đầu danh sách một lần (cờ `migVdict`).

Bộ đọc (`viDictOne`) lấy nội dung như sau:

- Bỏ script, style, nav, header, footer, form, quảng cáo; chọn vùng gốc theo thứ tự `#result-contents`, `#content-3`, `#content-5`, `#show-alter`, `#partofspeech`, `#bodyContent`, `.mw-parser-output`, `#content`, `article`, `main`, cuối cùng là `body`.
- Duyệt `h1–h6, li, p, dt, dd, div, td`; mỗi phần tử chỉ lấy chữ nằm trực tiếp trong nó (`ownText`), bỏ chữ của khối con. Cách này sửa lỗi cũ khi mục nghĩa chứa danh sách ví dụ lồng bên trong.
- Phần tử hoặc cha (trong 4 cấp) có tên lớp chứa `exam`, `vidu` hoặc `ex` được coi là ví dụ và gắn dưới nghĩa ngay trước nó.
- Tiêu đề `h1–h6` thành dòng tiêu đề; tối đa 80 mục; nguồn chỉ được chấp nhận khi có từ 2 mục.

### Tab Longman (`longman`)

Tải `ldoceonline.com/search/english/direct/?q={từ}`, rồi đọc các `.dictentry`: từ khóa (`.HWD`), phiên âm (`.PronCodes`), loại từ (`.POS`), ngữ pháp (`.GRAM`), từng nghĩa (`.Sense` với `.SIGNPOST`, `.DEF`, `.EXAMPLE`) và nghĩa phụ (`.Subsense`). Tối đa 40 nghĩa, mỗi nghĩa tối đa 2 ví dụ. Không tìm thấy mục chính xác thì lấy các liên kết `/dictionary/` làm gợi ý (nhấn Enter để tra). Longman chỉ tra từ tiếng Anh.

### Tab Đồng nghĩa (`synonyms`)

Dùng chung một lần tải trang Longman (hàm `ldocePage` nhớ kết quả theo từ). Longman Language Activator không có bản web công khai, nên tab lấy phần tương đương ngay trong trang LDOCE:

| Phần | Cách nhận diện | Cách hiển thị |
| --- | --- | --- |
| SYNONYMS / OPPOSITES | `.SYN`, `.OPP`, `.RELATEDWD` nằm trực tiếp trong `.Sense` | Mỗi nghĩa một mục, nhãn SYN/OPP ở dòng ví dụ |
| THESAURUS | `.ThesBox` (và biến thể tên lớp), tách mục theo lớp `DEF`/`EXAMPLE`/nhãn | Từng mục: từ khóa, phần trong ngoặc và nhãn (informal...), định nghĩa, ví dụ |
| COLLOCATIONS | `.ColloBox` | Nhóm theo tiêu đề (verbs, adjectives...), mục ngắn gộp một dòng |
| WORD FAMILY | `.wordfams` | Nhóm theo loại từ, từ gộp một dòng ngăn bởi dấu chấm giữa |

Bộ tách nhóm (`listBoxItems`) nhận tiêu đề nhóm qua tên lớp (`pos`, `title`, `head*`, `gram`, `group`), qua chữ in hoa toàn bộ hoặc qua tên loại từ. Nếu không nhận ra cấu trúc, nội dung vẫn hiển thị có khoảng trắng (`spacedText`) nhưng nhóm có thể chưa tách đúng.

## IPA và âm thanh

Phím `p` phát giọng Mỹ, `P` phát giọng Anh; thanh IPA trên kết quả luôn có hai nút ▶ US (p) và ▶ UK (P), nút nào không có file thì ghi thêm "·máy" (dùng giọng đọc của trình duyệt). Rê chuột vào nút để xem đường dẫn file âm thanh, hữu ích khi gỡ lỗi.

### Nguồn dữ liệu

| Nguồn | IPA | File âm thanh | Nhận diện giọng |
| --- | --- | --- | --- |
| Longman | `.PronCodes`, lấy phần trước dấu `$` | Thuộc tính `data-src-mp3`, `data-src-ogg`, hoặc `audio source` trên toàn trang | Lớp `amefile`/`brefile`, đường dẫn `ameProns`/`breProns`, hoặc tiêu đề `American`/`British` |
| dictionaryapi.dev | `phonetic` và `phonetics[].text`, tối đa 3 | `phonetics[].audio` | Tên file chứa `-us.`, `-uk.`, `-au.` |
| Giọng máy | — | `speechSynthesis`, chọn giọng `en-US` hoặc `en-GB` nếu máy có | Dự phòng cuối cùng |

Hai nguồn được gộp trong `mergePron`: file của Longman đứng trước, bỏ file trùng URL hoặc trùng nhãn giọng. IPA lấy từ dictionaryapi.dev chỉ dùng cho từ tiếng Anh dạng chữ cái (không dùng cho truy vấn tiếng Việt).

### Thứ tự phát và báo lỗi

1. Phát trực tiếp bằng phần tử `Audio`.
2. Lỗi thì tải file bằng `fetch` rồi phát từ blob (tránh một số chặn hotlink).
3. Vẫn lỗi thì dùng giọng máy; thanh trạng thái ghi lý do, ví dụ "HTTP 403", "trình duyệt chặn tự phát", "không có file US". Nếu máy không có giọng đọc, thông báo nói rõ điều đó.

### Referer của Longman

Máy chủ âm thanh có thể từ chối yêu cầu không mang Referer của trang Longman. `rules.json` dùng `declarativeNetRequest` để đặt Referer `https://www.ldoceonline.com/` cho các URL khớp `^https://(www\.ldoceonline\.com|d27ucmmhxk51xv\.cloudfront\.net)/media/english/`, áp cho loại yêu cầu media, xmlhttprequest và other. Quy tắc cần quyền truy cập tên miền tương ứng trong `host_permissions`. Tên miền CDN `d27ucmmhxk51xv.cloudfront.net` là trí nhớ, chưa xác minh; nếu file âm thanh thực tế nằm ở tên miền khác thì phải thêm vào cả `rules.json` lẫn `manifest.json`.

Khung iframe của hộp tra từ được cấp `allow="autoplay; clipboard-write"` trong `background.js` để trình duyệt không chặn phát âm thanh và copy. Tùy chọn "Tự động phát âm" trong Options (khóa `autoplay`) phát giọng Mỹ ngay khi có dữ liệu phát âm lần đầu.

## Sổ từ vựng

Sổ từ vựng lưu trong `chrome.storage.local` dưới khóa `vocab`, là một đối tượng có khóa là từ viết thường. Quyền `unlimitedStorage` bỏ giới hạn dung lượng; lớp truy cập nằm trong `vocab.js` (`allWords`, `getWord`, `putWord`, `delWord`, `replaceAll`, `newEntry`).

### Lược đồ một mục

| Trường | Kiểu | Ý nghĩa |
| --- | --- | --- |
| `word` | chuỗi | Từ hoặc cụm từ, giữ nguyên chữ hoa/thường; khóa trong đối tượng là bản viết thường |
| `ipa` | chuỗi | Phiên âm, tự điền từ thanh IPA khi lưu |
| `meanings` | mảng chuỗi | Các nghĩa; không trùng lặp |
| `examples` | mảng chuỗi | Các câu ví dụ |
| `note` | chuỗi | Ghi chú tự do |
| `created`, `updated` | số (mili giây) | Thời điểm tạo và sửa gần nhất |

### Lưu và sửa khi đang tra

- `m`: tạo mục nếu chưa có. Nếu con trỏ đang ở một nghĩa (mục dạng `sense` hoặc `term`) thì thêm nghĩa đó và câu ví dụ đầu tiên của nó. Bấm `m` ở nhiều nghĩa khác để gom thêm.
- `e`: mở khung ghi chú gồm ô nghĩa, ô ví dụ và ô ghi chú; mỗi dòng là một mục. Ctrl-Enter lưu.
- Từ đã lưu có dấu ★ trên thanh IPA.

### Trang sổ từ vựng (`vocab.html`)

Mở bằng phím `E` hoặc liên kết trong Options. Có ô lọc (tìm trong từ, IPA, nghĩa, ví dụ, ghi chú), sắp xếp theo mới sửa, mới thêm hoặc A→Z, thêm từ thủ công, sửa, xóa và nút 🔊 đọc bằng giọng máy. Trang tự cập nhật khi dữ liệu đổi từ hộp tra từ (`storage.onChanged`).

### Xuất và nhập

| Định dạng | Tên file | Nội dung |
| --- | --- | --- |
| Markdown | `vimdict-vocab.md` | Mỗi từ một mục `##` kèm IPA, nghĩa dạng gạch đầu dòng, ví dụ dạng trích dẫn, ghi chú |
| CSV | `vimdict-vocab.csv` | Cột `word, ipa, meanings, examples, note, created`; nghĩa ngăn bởi ` ;  `, ví dụ ngăn bởi \` |
| Anki (TSV) | `vimdict-anki.txt` | Mặt trước: từ + IPA; mặt sau: nghĩa, ví dụ in nghiêng, ghi chú, ngăn bởi `<br>` |
| JSON | `vimdict-vocab.json` | Toàn bộ đối tượng sổ từ; dùng để sao lưu và khôi phục |

Nhập JSON chấp nhận cả đối tượng lẫn mảng các mục. Từ đã có sẽ được gộp: nghĩa và ví dụ hợp lại không trùng, các trường còn lại lấy từ file nhập. Không có bước xác nhận trước khi gộp, nên nên xuất JSON trước khi nhập.

## Cài đặt, khóa lưu trữ và quyền

Mọi dữ liệu người dùng nằm trong `chrome.storage.local` với năm khóa dưới đây. Trang Options (`options.html`) chỉ sửa được `autoplay`, `srcEn`, `srcVi`.

### Khóa chrome.storage.local

| Khóa | Kiểu | Dùng cho | Ghi bởi |
| --- | --- | --- | --- |
| `vocab` | đối tượng | Sổ từ vựng | `vocab.js`, `vocab-page.js` |
| `srcEn` | chuỗi, mỗi dòng một mẫu URL | Nguồn Anh→Việt, thử từ trên xuống | `options.js`, `providers.js` (di trú) |
| `srcVi` | như `srcEn` | Nguồn Việt→Anh | như trên |
| `autoplay` | boolean | Tự phát giọng Mỹ khi tra | `options.js`, đọc trong `ui.js` |
| `migVdict` | boolean | Cờ đã chèn vdict.com lên đầu danh sách cũ | `providers.js` |

Không lưu khóa nào thì `providers.js` dùng danh sách mặc định (hằng `DEFAULTS`). Khi bấm Lưu trong Options, trang kiểm tra từng URL hợp lệ rồi gọi `chrome.permissions.request` cho các tên miền mới.

### Quyền trong manifest

| Quyền | Lý do |
| --- | --- |
| `activeTab`, `scripting` | Chèn hộp tra từ vào tab hiện tại sau khi bấm phím tắt |
| `storage`, `unlimitedStorage` | Lưu sổ từ và cài đặt, không giới hạn dung lượng |
| `declarativeNetRequest` | Đặt Referer cho file âm thanh Longman (`rules.json`) |
| `host_permissions` | Cho trang của extension gọi `fetch` tới: ldoceonline.com, d27ucmmhxk51xv.cloudfront.net, tratu.soha.vn, tratu.coviet.vn, vdict.com (cả www), vtudien.com, vi.wiktionary.org, api.dictionaryapi.dev, không bị CORS chặn |
| `optional_host_permissions` | `https://*/*` và `http://*/*`, xin khi thêm tên miền mới trong Options |
| `web_accessible_resources` | Cho `ui.html` nhúng được thành iframe trên mọi trang (`<all_urls>`) |
| `commands` | Hai phím tắt: `toggle-dict` (Alt+Z) và `_execute_action` (Alt+Shift+Z) |

Thêm nguồn mới bắt buộc phải có tên miền trong `host_permissions` (cố định) hoặc được cấp qua Options (tùy chọn); thiếu quyền thì `fetch` báo lỗi CORS.

## Hướng dẫn mở rộng

Mọi thay đổi thường chỉ đụng một trong ba file: `providers.js` (dữ liệu), `ui.js` (phím và hiển thị), `manifest.json` (quyền). Sau khi sửa, tải lại extension và các tab đang mở.

### Thêm hoặc đổi nguồn Anh–Việt

1. Thêm một dòng mẫu URL vào ô Anh→Việt hoặc Việt→Anh trong Options (dùng `{q}` hoặc `{q_}`), hoặc sửa hằng `DEFAULTS` trong `providers.js` nếu muốn đổi mặc định.
2. Nếu tên miền mới, thêm vào `host_permissions` hoặc để Options xin quyền khi lưu.
3. Nếu nội dung lấy về thiếu hoặc lẫn rác, thêm tên vùng gốc của trang vào danh sách `querySelector` đầu hàm `viDictOne`, và tên lớp của phần ví dụ vào biểu thức trong `isExample`.

### Thêm một tab mới

1. Thêm `{ id: 'abc', label: 'Tên tab' }` vào mảng `SOURCES` trong `providers.js`; giao diện tự vẽ tab, đếm kết quả và cho chuyển bằng `h` `l`.
2. Viết hàm `async function abc(q, lang)` trả về `{ items, url }` rồi đăng ký vào đối tượng `impl`. `url` là trang mở khi bấm `o`. Ném lỗi hoặc trả `empty: true` khi không có kết quả.
3. Thêm tên miền vào `host_permissions`.

Mỗi mục trong `items` thuộc một trong các kiểu sau (`ui.js`, hàm `render`):

| `type` | Trường dùng | Hiển thị |
| --- | --- | --- |
| `head` | `head`, `pron`, `pos` | Dòng tiêu đề đậm, phiên âm xám, nhãn xanh nghiêng |
| `sense` | `pos`, `text`, `examples[]` | Một nghĩa, nhãn đứng trước, ví dụ thụt vào dưới |
| `term` | `head`, `pron`, `text`, `examples[]` | Từ khóa đậm, phần phụ xám, định nghĩa dưới |
| `text` | `text` | Dòng chữ thường, không tính vào số đếm trên tab |
| `suggest` | `text`, `search` | Gợi ý; Enter hoặc click sẽ tra `search` |

Thêm `ipa` và `audio: [{label, url}]` vào kết quả nếu nguồn có phiên âm, rồi gọi `mergePron` trong `runSearch` như đang làm cho Longman.

### Thêm phím NORMAL

1. Thêm `case` mới trong `switch` của `onNormalKey` (`ui.js`).
2. Phím hai bước theo mẫu `g` và `y`: gọi `setPending('x')`, rồi xử lý ở nhánh `state.pending === 'x'` phía trên.
3. Cập nhật bảng trợ giúp trong `ui.html` và dòng gợi ý `updateHint` để hộp không nói sai.

### Việc nhỏ khác

- Đổi phím tắt mặc định: sửa `commands` trong `manifest.json`; người dùng đã đặt phím thủ công thì giữ giá trị của họ.
- Thêm định dạng xuất sổ từ: thêm hàm vào `exporters`, tên file vào `files` (`vocab-page.js`) và một nút `data-exp` trong `vocab.html`.
- Ghi thẳng vào một file cố định trên máy không làm được bằng extension thuần: trình duyệt chỉ cho tải file xuống. Nếu cần, hướng khả thi là File System Access API trên trang sổ từ (cần thao tác bấm chuột để cấp quyền mỗi phiên), chưa làm.

## Gỡ lỗi và kiểm thử

Phần lớn lỗi thực tế đến từ việc một trang từ điển đổi cấu trúc HTML, nên cách gỡ lỗi nhanh nhất là mở giao diện trực tiếp và xem lỗi hiện ngay trên tab.

### Cách xem lỗi

- Mở giao diện như một trang thường: `chrome-extension://<ID>/ui.html#q=hello` (ID xem ở trang extensions). Thêm `#win=1&q=hello` để giả lập chế độ cửa sổ riêng. Mở DevTools trên trang đó để xem console và mạng.
- Service worker: bấm liên kết service worker trên thẻ extension để xem log của `background.js`.
- Thanh trạng thái dưới hộp báo lý do lỗi âm thanh; rê chuột vào nút ▶ xem URL file.
- Tab Anh–Việt báo `Mọi nguồn đều lỗi` kèm tên miền và lý do từng trang.

### Triệu chứng và hướng xử lý

| Triệu chứng | Nguyên nhân thường gặp | Nơi sửa |
| --- | --- | --- |
| Tab trống hoặc thiếu nghĩa | Trang đổi tên phần tử HTML | Selector trong `viDictOne` hoặc `longman` (`providers.js`) |
| Nghĩa lẫn với ví dụ | Tên lớp phần ví dụ không khớp biểu thức | `isExample` |
| Chữ dính liền trong hộp Đồng nghĩa | Không nhận ra tên lớp `DEF`, `EXAMPLE` hoặc tiêu đề nhóm | `segments`, `thesaurusEntries`, `listBoxItems` |
| Không có tiếng, nút ghi "·máy" | Không tìm thấy file trên trang Longman | `collectLongmanAudio` |
| Phát báo `HTTP 403` | Máy chủ âm thanh từ chối; tên miền khác với dự đoán | `rules.json` và `host_permissions` |
| Lỗi CORS trong console | Thiếu quyền tên miền | `manifest.json` hoặc cấp quyền qua Options |
| Alt+Z không hiện hộp trên một trang | Trang chặn iframe (CSP) hoặc là trang `vivaldi://`, cửa hàng extension | Tự chuyển sang cửa sổ riêng sau 1,5 giây; không cần sửa |
| Mất focus sau khi chuyển tab | Trình duyệt trả focus về trang | `toggleOverlay` và `restoreFocus`: đã xử lý, báo lại nếu tái diễn |

### Kiểm thử tự động bằng Playwright

Mã được thử trong Chromium không giao diện bằng Playwright: nạp extension bằng `--disable-extensions-except` và `--load-extension` với `launchPersistentContext` và `--headless=new`, lấy ID từ URL của service worker, mở `ui.html`, bấm phím thật bằng `page.keyboard`. Vì môi trường phát triển không truy cập được các trang từ điển, các trang này được giả lập bằng `context.route` với HTML tự viết.

| Đã kiểm | Cách kiểm |
| --- | --- |
| Phím Vim, đếm, `gg`, `yy`, chuyển tab | Bấm phím rồi đọc con trỏ và tab đang chọn |
| Sổ từ vựng: lưu, ghi chú, xuất Markdown, trang sổ | Đọc `chrome.storage.local` từ service worker và nội dung trang sổ |
| Âm thanh `p` và `P`, đường báo lỗi HTTP 403 | File WAV nhỏ cho Longman và mã 403 cho CDN giả lập |
| Tab Đồng nghĩa: Thesaurus, Collocations, Word family | Trang Longman giả lập có cấu trúc tôi đoán |
| Nguồn vdict.com với mục nghĩa chứa ví dụ lồng | Trang giả lập dạng `ul > li > ul` |
| Lấy lại focus | Hàm `toggleOverlay` trích từ `background.js` chạy trên trang thử; không giả lập được chuyển tab thật và phím tắt của hệ điều hành |

Các kịch bản thử này hiện nằm trong thư mục tạm của phiên làm việc, không nằm trong `viet-dict-ext.zip`. Nếu muốn giữ lại để chạy về sau, cần viết lại hoặc nhờ thêm vào thư mục `tests/` của dự án.

## Lỗi đã biết, việc nên làm tiếp, nhật ký thay đổi

Rủi ro lớn nhất hiện nay là các bộ đọc HTML chưa được thử trên trang thật, nên một số tab có thể trống hoặc tách sai cho đến khi chỉnh theo HTML thực tế.

### Điều chưa được xác minh

- Các tên phần tử của Longman: `.dictentry`, `.HWD`, `.PronCodes`, `.Sense`, `.DEF`, `.EXAMPLE`, `.ThesBox`, `.ColloBox`, `.wordfams`, `.SYN`, `.OPP`, thuộc tính `data-src-mp3`.
- URL và cấu trúc trang của vdict.com (`{q},1,0,0.html`) và đường dẫn mục Lạc Việt trên Cồ Việt.
- Tên miền CDN âm thanh `d27ucmmhxk51xv.cloudfront.net`.
- Tác dụng thật của quy tắc Referer lên máy chủ âm thanh Longman.
- Việc lấy lại focus khi chuyển tab: chỉ mô phỏng được, chưa thử bằng chuyển tab thật trên Vivaldi.

### Hạn chế sẵn có

- Longman Language Activator không có bản web công khai, nên tab Đồng nghĩa chỉ dùng phần tương đương trong trang LDOCE.
- Phím tắt chỉ chạy khi Vivaldi đang được focus; extension không gọi được từ ứng dụng khác.
- Sổ từ vựng nằm trong bộ nhớ trình duyệt, không phải một file tự cập nhật; đổi đường dẫn thư mục cài sẽ đổi ID và mất sổ nếu chưa xuất.
- Nhập JSON gộp luôn không hỏi xác nhận.
- Truy vấn tiếng Việt không dấu (ví dụ "xin chao") được coi là tiếng Anh; dùng tiền tố `vi:`.

### Việc nên làm tiếp

- [ ] Thử từng bộ đọc trên trang thật, lưu HTML mẫu vào `tests/fixtures/` rồi chỉnh selector theo đó.
- [ ] Đưa các kịch bản Playwright vào `tests/` để chạy lại được sau mỗi lần sửa.
- [ ] Sao lưu sổ từ tự động (xuất JSON định kỳ hoặc ghi vào file qua File System Access API).
- [ ] Thêm bước xác nhận khi nhập JSON.
- [ ] Thêm lịch sử từ đã tra gần đây và tra nhanh từ menu chuột phải.

### Nhật ký thay đổi (mới nhất trên cùng, ngày 16/12/2026, giờ Việt Nam)

| Mốc | Thay đổi |
| --- | --- |
| 10:04 | Collocations và Word family tách theo nhóm, không còn dính chữ |
| 09:57 | Hiển thị từng mục Thesaurus và tiêu đề THESAURUS rõ ràng |
| 09:51 | Bỏ tab IT (dữ liệu thuật ngữ cùng ô thêm thuật ngữ trong Options), thêm tab Đồng nghĩa lấy từ trang Longman |
| 05:47 | Sửa âm thanh: gửi Referer của Longman, báo lý do lỗi, cho phép autoplay trong iframe |
| 05:41 | Sửa vdict.com thiếu nghĩa: lấy chữ trực tiếp của từng phần tử (`ownText`) |
| 05:37 | Tự lấy lại focus khi quay về tab; Alt+Z hỏi hộp có đang giữ focus trước khi đóng |
| 05:32 | Đưa vdict.com lên đầu danh sách nguồn Anh–Việt |
| 05:24 | `p` = giọng Mỹ, `P` = giọng Anh; lấy mp3 Longman chắc tay hơn |
| 05:14 | Thêm IPA, âm thanh, sổ từ vựng (`m`, `e`, `E`, xuất/nhập) |
| 05:09 | Tab Anh–Việt thử nhiều nguồn dự phòng thay vì một |
| 04:58 | Bản đầu: hộp tra từ Alt+Z, phím Vim, ba tab (Anh–Việt, Longman, IT) |
