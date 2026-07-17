Đây là bản viết lại theo hướng rõ ràng hơn và có kế hoạch triển khai cụ thể.

---

# Mục tiêu

Hiện tại tôi đã có một codebase Automation Test hỗ trợ QC.

Workflow hiện tại:

```text
Excel Test Case
      ↓
Export CSV
      ↓
Convert thành Test Scenario
      ↓
Test Scenario + HTML
      ↓
Generate Automation Test Script
```

Vấn đề lớn nhất hiện nay là bước tạo **Test Scenario** vẫn đang phải viết thủ công, mất rất nhiều thời gian và dễ thiếu sót.

Mục tiêu là xây dựng một hệ thống AI Agent (Claude Code/Codex/OpenAI Agent...) có khả năng tự động sinh Test Scenario từ source code và tài liệu dự án thay vì đọc HTML hoặc viết bằng tay.

---

# Ý tưởng

AI Agent sẽ không chỉ đọc source code mà còn phải kết hợp nhiều nguồn dữ liệu.

Nguồn dữ liệu ưu tiên:

1. Requirement (Redmine)
2. Source code FE
3. HTML (chỉ dùng khi thật sự cần)

Lý do:

* Requirement mới là nguồn chính xác nhất.
* Code có thể bị implement sai.
* HTML chỉ là kết quả render cuối cùng, vừa tốn token vừa không chứa business logic.

Do đó AI phải luôn ưu tiên:

```
Requirement
    +
Source Code
    ↓
Generate Test Scenario

Nếu thiếu thông tin
    ↓
Đọc HTML bổ sung
```

---

# Kiến trúc mong muốn

```
                 Redmine MCP
                      │
          Requirement / Ticket
                      │
                      ▼

               AI Planning Layer
                      │
      ┌───────────────┴────────────────┐
      │                                │
      ▼                                ▼

 Git CLI / GitHub                Source Analyzer
   clone/pull                  React/Vue/Nuxt parser
      │                                │
      └───────────────┬────────────────┘
                      ▼

             Test Scenario Generator

                      ▼

             Export Test Scenario

                      ▼

      Automation Script Generator

                      ▼

              Playwright Test
```

---

# Các Skill nên xây dựng

## Skill 1 - Pull Project

Nhiệm vụ

* clone project
* checkout branch
* pull latest code
* đọc package.json
* xác định framework

Ví dụ

```
project pull

Input

Repository
Branch

Output

Working directory
Framework
App structure
```

CLI sử dụng

```
git clone

git checkout

git pull
```

---

## Skill 2 - Analyze Frontend

Không đọc toàn bộ project.

Chỉ index:

```
src/pages

src/views

src/router

src/components

src/app
```

AI cần build một cây navigation như:

```
Login

Dashboard

Company

User

Profile

Setting
```

Đồng thời map

```
Route

↓

Component

↓

API

↓

Business Flow
```

Ví dụ

```
/login

↓

LoginPage.vue

↓

POST /login

↓

redirect dashboard
```

---

## Skill 3 - Redmine Requirement Reader

Thông qua MCP.

Input

```
HAIJ-123
```

AI sẽ lấy

```
Title

Description

Acceptance Criteria

Attachment

Comment

History
```

Sau đó summarize thành

```
Business Requirement
```

---

## Skill 4 - Requirement vs Source Mapping

Đây là phần quan trọng nhất.

Ví dụ

Requirement

```
Company user
không được edit Email.
```

AI sẽ tìm

```
CompanyEdit.vue
```

phát hiện

```
Email textbox
disabled
```

hoặc

```
editable
```

Nếu khác nhau

AI ghi chú

```
Implementation mismatch.
```

Không được generate testcase chỉ dựa vào code.

---

## Skill 5 - Scenario Generator

Input

```
Requirement

+

Source Code
```

Output

```
Scenario

Pre-condition

Steps

Expected
```

Ví dụ

```
Scenario

Login Success

Precondition

Existing account

Steps

Open Login

Input Email

Input Password

Click Login

Expected

Dashboard displayed.
```

---

## Skill 6 - Coverage Checker

Đây là phần AI thường làm chưa tốt.

Ví dụ Requirement

```
User can delete company.
```

AI phải tự sinh thêm

```
Delete success

Delete cancel

Permission denied

Delete when company has employee

Delete already deleted

Delete API timeout

Delete network error

Delete validation
```

Không chỉ viết đúng happy path.

---

## Skill 7 - Automation Generator

Input

```
Scenario
```

↓

Output

```
Playwright

Cypress

Selenium
```

---

# CLI nên tích hợp

## Git CLI

```
git clone

git pull

git diff

git log

git show

git checkout
```

Đặc biệt

```
git diff origin/main...
```

để AI chỉ đọc phần thay đổi.

Điều này tiết kiệm token rất nhiều.

---

## Redmine MCP

Skill

```
Get Issue

Get Wiki

Get Attachment

Search Issue

Search Wiki
```

---

## File System

```
find

grep

ripgrep

fd

tree
```

để AI không cần đọc toàn bộ project.

---

## AST Parser

Thay vì đọc HTML.

AI nên đọc

```
Vue AST

React AST

JSX

TSX
```

để biết

```
Button

Input

Table

Form

Validation

API

Event
```

Điều này ít token hơn rất nhiều.

---

# Workflow đề xuất

```
Input

HAIJ-123
```

↓

```
Redmine MCP

↓

Requirement
```

↓

```
git pull
```

↓

```
git diff
```

↓

```
Analyze changed files
```

↓

```
Map Requirement

↓

Find Screen

↓

Find API

↓

Find Validation
```

↓

```
Generate Test Scenario
```

↓

```
QC review
```

↓

```
Generate Playwright
```

---

# Roadmap triển khai

### Phase 1

* Git Skill
* Redmine Skill
* Scenario Generator

> Có thể tự động tạo khoảng 70% Test Scenario.

### Phase 2

* Source Analyzer (AST)
* Coverage Checker
* Diff Analyzer

> Tăng độ chính xác và giảm lượng token tiêu thụ.

### Phase 3

* Automation Generator
* Self Review
* Duplicate Detection

> Tự động sinh Automation Test và phát hiện các Test Scenario bị trùng lặp.

---

# Mục tiêu cuối cùng

Xây dựng một AI Test Engineer hoạt động theo quy trình:

1. Nhận Issue ID từ Redmine.
2. Tự động lấy Requirement và Acceptance Criteria qua MCP.
3. Pull source code và chỉ phân tích các phần liên quan (ưu tiên `git diff` để giảm token).
4. Đối chiếu Requirement với implementation để phát hiện các điểm không khớp.
5. Sinh Test Scenario đầy đủ (happy path, validation, permission, edge cases, error cases).
6. Cho phép QC review/chỉnh sửa.
7. Tự động chuyển Test Scenario thành Automation Test (Playwright/Cypress/Selenium).

Cách tiếp cận này giúp AI dựa trên **requirement làm nguồn sự thật (source of truth)**, sử dụng **source code để xác thực implementation**, và chỉ sử dụng **HTML như nguồn bổ sung khi cần**, từ đó giảm đáng kể chi phí token, thời gian phân tích và công sức viết Test Scenario thủ công.
