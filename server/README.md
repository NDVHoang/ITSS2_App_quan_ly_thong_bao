# Backend Nhịp học

Node.js 22+, chạy từ thư mục `server/`:

```sh
npm ci
# Tạo .env từ .env.example, tự điền giá trị; không commit .env.
npm run dev
# Hoặc build và chạy với biến môi trường do hệ thống cung cấp:
npm run build
npm start
npm test
```

`MODEL`, `LLM_API_KEY`, `LLM_BASE_URL` bắt buộc; server dừng với lỗi rõ ràng nếu thiếu. `LLM_BASE_URL` là endpoint OpenAI-compatible (thường kết thúc `/v1`). `ALLOWED_ORIGINS` là danh sách origin frontend phân cách dấu phẩy; rỗng nghĩa là không cho cross-origin. `PORT` mặc định 3000. Frontend đặt `VITE_API_BASE_URL` bằng URL backend rồi build lại.

GET `/health`; POST `/classify`; POST `/summarize` dùng đúng hợp đồng trong `src/schemas/`. Sai input trả 400; body quá 1 MiB trả 413; tối đa 30 POST/phút/IP socket trả 429; lỗi AI trả 502 với thông báo cố định. Không ghi log/lưu nội dung thông báo. Timeout AI là 20 giây tổng cả fallback và retry. Không tin header IP do client gửi. Khi đặt sau proxy Render, socket có thể là IP proxy: giới hạn này mang tính bảo vệ chung; dùng proxy tin cậy và kho rate limit chung khi cần nhiều người dùng/instance.

## Structured output

Dùng [`@ai-sdk/openai-compatible`](https://ai-sdk.dev/providers/openai-compatible-providers) với `createOpenAICompatible({baseURL, apiKey, supportsStructuredOutputs:true})`. Pin AI SDK 6 vì yêu cầu dùng `generateObject`; API mới hơn chuyển sang `generateText` + `Output`.

Mặc định `generateObject` gửi `json_schema`. Chỉ khi provider báo không hỗ trợ structured output/response format mới chuyển `generateText` + `Output.json()` qua provider `supportsStructuredOutputs:false` để gửi `json_object`. Prompt JSON mode chứa JSON Schema kèm toàn bộ `.describe()` tiếng Việt. JSON được parse và validate lại bằng cùng Zod schema; sai thì thử thêm đúng một lần rồi trả 502. Không fallback cho lỗi xác thực hoặc kết nối. Kết quả route được validate thêm trước khi trả. Tests mock cả SDK và HTTP transport, không gọi AI thật.

Tóm tắt tự bổ sung tiêu đề gốc cho mọi ID bị bỏ sót, loại ID không tồn tại, giữ tổng số theo input và sắp xếp khẩn trước. Model nhận quy tắc từng tin có lịch/khẩn phải một dòng riêng; không có dữ liệu ngày giờ thì không suy diễn.

## Render

Tạo Web Service từ repo, chọn branch cần deploy:

- Root Directory: `server`
- Runtime: Node; đặt `NODE_VERSION=22`
- Build Command: `npm ci && npm run build`
- Start Command: `npm start`
- Health Check Path: `/health`
- Environment: đặt `MODEL`, `LLM_API_KEY`, `LLM_BASE_URL`, `ALLOWED_ORIGINS` (origin frontend thật); Render cung cấp `PORT`.

Không đưa key vào frontend hoặc PR. Sau deploy đặt `VITE_API_BASE_URL=https://<service>.onrender.com` ở nơi build frontend. Free instance có thể ngủ; frontend tự fallback khi timeout/lỗi. Chưa kiểm tra endpoint nhà cung cấp hoặc deploy Render thật.
