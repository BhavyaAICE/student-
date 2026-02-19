# Student Attendance System — Complete Feature List & Workflow

> Full documentation of every portal, screen, button, and workflow in the system.

---

## System Overview

```mermaid
graph TD
    A["🏠 Portal Select"] --> B["🎓 Student Portal"]
    A --> C["👨‍🏫 Teacher Portal"]
    A --> D["🔧 Admin Portal"]
    A --> E["🛡️ Super Admin Portal"]
    
    B --> B1["Login via College ID"]
    C --> C1["Login via Auth Token"]
    D --> D1["Login via Credentials"]
    E --> E1["Login via Credentials"]
```

The app opens to a **Portal Select** screen with 4 animated cards:

| Portal | Icon | Login Method | Route |
|--------|------|-------------|-------|
| Student | 🎓 | College ID (e.g. `24cs008`) | `StudentLogin` |
| Teacher | 👨‍🏫 | Teacher Auth Token | `TeacherLogin` |
| Admin | 🔧 | Admin credentials | `AdminLogin` |
| Super Admin | 🛡️ | Super Admin credentials | `SuperAdminLogin` |

---

## 🎓 Student Portal

### Login Screen
| Element | Action |
|---------|--------|
| ← Back | Returns to Portal Select |
| College ID input | Text field for student's unique ID |
| Continue button | Calls `studentLogin` API → saves session → navigates to Dashboard |

### Dashboard (Home Tab)

The student dashboard shows a greeting, attendance overview, today's schedule, pending ratings, quick actions, and enrolled subjects.

#### Header
| Button | Icon | Action |
|--------|------|--------|
| Logout | ⎋ | Clears session → returns to Portal Select |

#### Attendance Overview
- Displays attendance percentage as a progress ring
- Shows total classes attended vs total classes

#### Today's Schedule
- Lists today's timetable entries (subject, time, room, teacher)
- Tap **View Full Week →** to navigate to `StudentTimetable` screen

#### Pending Ratings
- Lists classes that the student hasn't rated yet
- Each card shows subject name, teacher, time
- Tap a card → navigates to `FacultyRating` screen with class/teacher params

#### Quick Actions Grid
| Tile | Icon | Navigates To | What It Does |
|------|------|-------------|--------------|
| View Marks | 📊 | `Marks` tab | View exam results by subject |
| Apply Leave | 📝 | `LeaveApply` tab | Submit leave applications |
| Notices | 📢 | `Notifications` tab | View college notifications |
| Timetable | 📅 | `StudentTimetable` | Full weekly timetable |
| Assignments | 📚 | `StudentAssignments` | View pending assignments |

#### Subjects List
- Shows all enrolled subjects with teacher name and code
- Tap a subject card → `SubjectDetail` screen

### Bottom Tab Bar (5 Tabs)

| Tab | Screen | Description |
|-----|--------|-------------|
| 🏠 Home | `StudentDashboard` | Main dashboard |
| 📚 Assignments | `StudentAssignments` | View all assignments with due dates |
| 📊 Marks | `MarksScreen` | View marks by exam type |
| 📝 Leave | `LeaveApplyScreen` | Apply for leave + view history |
| 🔔 Notifications | `NotificationsScreen` | View notices with badge count |

---

### Student Timetable Screen
| Element | Action |
|---------|--------|
| Day tabs (Mon–Sat) | Switch between days |
| Back button | Returns to previous screen |
| Slot cards | Show subject, teacher, room, time, batch |
| Auto-polls | Refreshes every 30 seconds for version changes |

### Faculty Rating Screen
| Element | Action |
|---------|--------|
| ← Back | Returns to previous screen |
| Star rating (1–5) | Tap stars to set rating |
| Comments text input | Optional feedback text |
| Submit Feedback button | Calls `submitFacultyRating` API → shows success alert → goes back |

### Subject Detail Screen
| Element | Action |
|---------|--------|
| ← Back | Returns to dashboard |
| Assignments tab | Lists assignments with due dates, status badges |
| Materials tab | Lists uploaded study materials |
| Download button | Opens material URL via `Linking.openURL` |

### Leave Apply Screen
| Element | Action |
|---------|--------|
| Start Date picker | Select leave start date |
| End Date picker | Select leave end date |
| Reason text input | Enter reason for leave |
| Pick Certificate button | Opens image picker for medical certificate |
| Submit Leave button | Calls `applyLeave` API with form data |
| Leave History section | List of past applications with status (Pending/Approved/Rejected) |

### Marks Screen
| Element | Action |
|---------|--------|
| Exam type tabs | Filter by Mid-1, Mid-2, Finals, etc. |
| Subject cards | Show marks, percentage, grade with color coding |
| Overall stats | Average percentage and grade display |

### Notifications Screen
| Element | Action |
|---------|--------|
| Pull-to-refresh | Reloads notifications |
| Notification cards | Show title, message, date, type icon |
| Attachment links | Tap to download attached documents |
| Image attachments | Tap to view in full-screen modal |
| Unread badge | Tab icon shows count of unseen notifications |

### Assignments Screen
| Element | Action |
|---------|--------|
| Assignment cards | Show title, subject, due date |
| Status badges | Due Soon (yellow), Overdue (red) |
| Unread badge | Tab icon shows count of new assignments |

---

## 👨‍🏫 Teacher Portal

### Login Screen
| Element | Action |
|---------|--------|
| ← Back | Returns to Portal Select |
| Auth Token input | Paste teacher's unique auth token |
| Login button | Validates token → saves session → navigates to Dashboard |

### Dashboard (Home Tab)

#### Header
| Button | Icon | Action |
|--------|------|--------|
| 🔄 Refresh | Reloads all dashboard data |
| 🔔 Notifications | Navigates to `TeacherNotifications` tab |
| ⎋ Logout | Clears session → returns to Portal Select |

Shows **Batch Admin badge** if teacher is assigned as batch admin (displays year + section).

#### Quick Actions Grid
| Tile | Icon | Navigates To | What It Does |
|------|------|-------------|--------------|
| My Schedule | 📅 | `TeacherTimetable` | View weekly teaching schedule |
| Mark Attendance | 📸 | `MarkAttendance` | AI camera scan attendance |
| Manual Entry | ✍️ | `ManualAttendance` | Manual checkbox attendance |
| Enter Marks | 📊 | `EnterMarks` | Grade students by class |
| Assignments | 📚 | `Assignments` | Create/manage assignments |

#### Batch Management Section *(only visible to Batch Admins)*
| Tile | Icon | Navigates To | What It Does |
|------|------|-------------|--------------|
| Requests | 🔔 | `BatchAdmin` (leaves tab) | Review pending leave requests |
| Register | ➕ | `BatchAdmin` (register tab) | Register new students |
| My Batch | 👥 | `BatchAdmin` (students tab) | View/manage batch students |

#### Today's Classes
- Lists scheduled classes with subject, section, time, room
- Tap a class card → navigates to `MarkAttendance` with that class pre-selected
- Each card has a **Take Attendance →** button

### Bottom Tab Bar (6 Tabs)

| Tab | Screen | Description |
|-----|--------|-------------|
| 🏠 Home | `TeacherDashboard` | Main dashboard |
| 📸 Attendance | `MarkAttendance` | AI camera scan |
| 📅 Schedule | `TeacherTimetable` | Weekly timetable |
| 📚 Assignments | `AssignmentsScreen` | Create/manage assignments |
| 📊 Marks | `EnterMarks` (MarksClassSelectionScreen) | Enter student marks |
| 🔔 Notices | `TeacherNotifications` | View notifications with badge |

---

### Mark Attendance Screen (AI Camera Scan)
```mermaid
graph LR
    A["Select Class"] --> B["Camera Scan"]
    B --> C["AI Processing"]
    C --> D["Review Roster"]
    D --> E["Submit Attendance"]
```

| Phase | Elements | Actions |
|-------|----------|---------|
| **Class Selection** | Class cards list | Tap to select a class for attendance |
| **Camera Scan** | Camera preview + Capture button | Take photo → sends to `scanAttendance` API |
| **AI Processing** | Progress indicator | Polls `getScanStatus` until AI finishes face recognition |
| **Review Roster** | Student checklist | Toggle individual students present/absent |
| | Select All / Deselect All buttons | Bulk select/deselect |
| | Search bar | Filter students by name |
| **Submit** | Confirm Attendance button | Confirmation alert → calls `submitAttendance` API |
| | ← Back | Return to class selection (resets state) |

### Manual Attendance Screen
| Element | Action |
|---------|--------|
| Subject dropdown | Select which subject to take attendance for |
| Section/Year auto-filled | Based on teacher's assigned classes |
| Student checklist | Toggle each student present/absent |
| Mark All Present | Sets everyone to present |
| Mark All Absent | Sets everyone to absent |
| Submit Attendance | Calls `submitAttendance` API |

### Batch Admin Screen (3 Tabs)
| Tab | Features |
|-----|----------|
| **📋 Leave Requests** | List of pending leave applications. Each has Approve ✅ and Reject ❌ buttons. Can view attached medical certificate. |
| **➕ Register Student** | Form: Name, College ID, Email, Phone, Photo (camera or gallery). Submit calls `registerStudent` API. |
| **👥 Students List** | Shows all batch students with name, college ID, email. Each has a 🗑️ Delete button with confirmation alert. |

### Assignments Screen
| Element | Action |
|---------|--------|
| ➕ Create Assignment | Opens modal: Title, Description, Subject dropdown, Due Date, Image picker |
| Assignment cards | Show title, subject, due date, created date |
| 🗑️ Delete button | Confirmation alert → calls `deleteAssignment` API |
| Pull-to-refresh | Reloads assignments |

### Marks Entry Flow
```mermaid
graph LR
    A["MarksClassSelectionScreen"] --> B["Select Class/Subject"]
    B --> C["Choose Section"]
    C --> D["MarksEntryDetailScreen"]
    D --> E["Enter marks per student"]
    E --> F["Submit All"]
```

| Screen | Elements | Actions |
|--------|----------|---------|
| **Class Selection** | Class cards grouped by subject | Tap → section picker modal |
| **Section Picker** | Section buttons (A, B, C…) | Select → navigates to detail screen |
| **Marks Entry Detail** | Exam Type picker (Mid-1, Mid-2, Finals) | Select exam type |
| | Student list with marks input | Enter numeric marks for each student |
| | Submit Marks button | Confirmation → calls `submitMarks` API |

### Teacher Timetable Screen
| Element | Action |
|---------|--------|
| Day tabs (Mon–Sat) | Switch between days |
| Slot cards | Show subject, section, room, time |

### Teacher Notifications Screen
| Element | Action |
|---------|--------|
| Pull-to-refresh | Reloads notifications |
| Notification cards | Title, message, type icon, date |
| Unread badge | Shows unseen count on tab icon |

---

## 🔧 Admin Portal

### Login Screen
| Element | Action |
|---------|--------|
| ← Back | Returns to Portal Select |
| Username/Password inputs | Admin credentials |
| Login button | Authenticates → saves session → navigates to Dashboard |

### Dashboard (Home Tab)

#### Header
| Element | Action |
|---------|--------|
| Quick Stats scroll | Shows Students, Teachers, Avg Attendance, Branches, Sections counts |
| ⏻ Logout | Returns to Portal Select |

#### Student Distribution
- Expandable branch cards showing student count per branch
- Tap to expand → shows section breakdown with student counts

#### Navigation Grid (12 Tiles)
| Tile | Icon | Route | Description |
|------|------|-------|-------------|
| Branches | 🏛️ | `ManageBranches` | Create/edit/delete departments |
| Sections | 📋 | `ManageSections` | Manage class divisions & assign batch admins |
| Subjects | 📚 | `ManageSubjects` | Add/delete/import course subjects |
| Teachers | 👨‍🏫 | `ManageTeachers` | Full teacher lifecycle management |
| Students | 🎓 | `ManageStudents` | Student directory with filters |
| Timetable | 📅 | `ManageTimetable` | Build & publish class schedules |
| Notices | 📢 | `SendNotifications` | Broadcast notifications |
| Debarred | ⚠️ | `DebarredList` | Students below attendance threshold |
| Ratings | ⭐ | `FacultyRatings` | Faculty feedback analytics |
| Rollover | 🔄 | `BranchAllocation` | Transfer students between sections/years |
| Leave Log | 📋 | `LeaveLog` | All leave application records |
| Attendance | 📊 | `AttendanceOverview` | Attendance statistics overview |

### Bottom Tab Bar (4 Tabs)

| Tab | Screen | Description |
|-----|--------|-------------|
| 🏠 Home | `AdminDashboard` | Main dashboard with tiles |
| 👨‍🏫 Teachers | `ManageTeachers` | Teacher management |
| 📢 Notify | `SendNotifications` | Send notifications |
| ⚠️ Debarred | `DebarredList` | Debarred student list |

---

### Manage Branches Screen
| Element | Action |
|---------|--------|
| ➕ Add Branch | Modal: Branch name + code → calls `createBranch` API |
| Branch cards | Show name, code, student count |
| ✏️ Edit | Opens edit modal |
| 🗑️ Delete | Confirmation → calls `deleteBranch` API |
| Tap branch card | Navigates to `BranchDetail` screen |

### Manage Teachers Screen
| Element | Action |
|---------|--------|
| ➕ Add Teacher | Modal: Name, email, subjects (multi-select), years → `createTeacher` |
| Teacher cards | Show name, subjects, token |
| ✏️ Edit | Modify teacher details → `updateTeacher` |
| 🗑️ Delete | Confirmation → `deleteTeacher` |
| 🔑 Regenerate Token | New auth token → `regenerateTeacherToken` |
| 📋 Copy Token | Copy token to clipboard |
| 👥 Assign Batch Admin | Modal: select branch, year, section → `assignBatchAdmin` |

### Manage Sections Screen
| Element | Action |
|---------|--------|
| Branch dropdown | Filter by department |
| Year tabs | Filter by study year |
| Section cards | Show section name, batch admin info |
| Assign Admin button | Assign a teacher as batch admin |

### Manage Subjects Screen
| Element | Action |
|---------|--------|
| Branch dropdown | Filter by department |
| Year selector | Filter by year |
| ➕ Add Subject | Modal: Name, Code, Teacher → `createSubject` via API |
| Add Another button | Quick-add multiple subjects |
| 📥 Import | Import subjects from JSON |
| 🗑️ Delete Subject | Confirmation → `deleteSubject` |

### Student Directory Screen
| Element | Action |
|---------|--------|
| Search bar | Filter students by name/ID |
| Branch dropdown | Filter by department |
| Year tabs | Filter by study year |
| Student cards | Show name, college ID, section, year |
| Pull-to-refresh | Reloads data |

### Timetable Screen
```mermaid
graph TD
    A["Select Branch + Year"] --> B["Select/Create Section"]
    B --> C["Initialize Slots"]
    C --> D["Fill Day × Slot Grid"]
    D --> E["Publish Timetable"]
```

| Element | Action |
|---------|--------|
| Branch/Year/Section selectors | Choose which timetable to edit |
| Initialize button | Creates default time slots for a section |
| Day × Slot grid | Tap any cell to assign subject/teacher/room/batch |
| ➕ Add Slot | Add a new time slot |
| ✏️ Edit Slot | Modify start/end time |
| ✂️ Split Slot | Split a slot into two |
| 🔗 Merge Slots | Merge adjacent slots |
| 🗑️ Delete Slot | Remove a time slot |
| ➕ Add Batch | Create sub-batches (e.g., A1, A2) for lab sessions |
| 📱 Publish | Publish timetable to students (increments version) |
| Section status badges | Shows Draft/Published/Not Started per section |

### Send Notifications Screen
| Element | Action |
|---------|--------|
| Target type buttons | All Students / By Branch / By Section |
| Branch/Year/Section dropdowns | Conditional on target type |
| Title input | Notification title |
| Message input | Notification body |
| 📎 Attach Images | Pick from gallery (multi-select) |
| 📎 Attach Documents | Pick files |
| ✕ Remove attachment | Remove an attached file |
| Preview section | Shows target audience summary |
| Send Notification button | Calls `sendNotification` API |
| History list | Past notifications with delete button |

### Debarred List Screen
| Element | Action |
|---------|--------|
| Branch/Year/Section dropdowns | Filter criteria |
| Start/End date pickers | Date range filter |
| Apply Filters button | Loads debarred students |
| Student cards | Show name, ID, attendance %, present/total |
| Expandable cards | Tap to expand for more details |
| 📥 Download Excel | Exports list as Excel file to device |

### Faculty Ratings Screen
| Element | Action |
|---------|--------|
| Overview / Reviews tabs | Switch between views |
| Overview | Average rating, total reviews, teacher leaderboard with bar charts |
| Reviews | Individual student reviews: teacher, subject, rating, comment, date |
| Pull-to-refresh | Reloads data |

### Leave Log Screen
| Element | Action |
|---------|--------|
| Status tabs | All / Approved / Rejected / Pending |
| Search bar | Filter by student name |
| Leave cards | Student name, dates, reason, status badge |
| Expand card | Shows full details + certificate link |
| Certificate link | Opens in browser |
| Pull-to-refresh | Reloads data |

### Attendance Overview Screen
| Element | Action |
|---------|--------|
| Section cards | Branch → Year → Section breakdown |
| Progress bars | Attendance percentage per section with color coding |
| Pull-to-refresh | Reloads data |

### Branch Allocation (Student Transfer) Screen
```mermaid
graph LR
    A["Select Source\nBranch/Year/Section"] --> B["Select Target\nBranch/Year/Section"]
    B --> C["Pick Students"]
    C --> D["Transfer"]
    D --> E["Old data cleaned\n+ Students moved"]
```

| Element | Action |
|---------|--------|
| Source Branch dropdown | Select origin department |
| Source Year dropdown | Select origin year |
| Source Section dropdown | Select origin section |
| Target Branch dropdown | Select destination department |
| Target Year dropdown | Select destination year |
| Target Section dropdown | Select destination section |
| Student checkboxes | Select which students to transfer |
| Select All / Deselect All | Bulk selection |
| Transfer Students button | Confirmation → calls `transferStudents` API |
| Post-transfer | Deletes old attendance, marks, leave records. Shows cleanup summary. |

---

## 🛡️ Super Admin Portal

### Login Screen
| Element | Action |
|---------|--------|
| ← Back | Returns to Portal Select |
| Username/Password inputs | Super Admin credentials |
| Login button | Authenticates → saves session → navigates to Dashboard |

### Dashboard (Home Tab)

#### Header
| Element | Action |
|---------|--------|
| Quick KPIs scroll | Students, Teachers, Attendance %, Branches, Today's Classes |
| ⏻ Logout | Returns to Portal Select |

#### Filter Bar
| Element | Action |
|---------|--------|
| Branch pill | Opens branch filter dropdown |
| Year pill | Opens year filter dropdown |
| ✕ Clear | Resets all filters |

#### KPI Cards (6)
| Card | Shows |
|------|-------|
| 🎓 Total Students | Student count (filtered) |
| 📅 Today's Classes | Number of scheduled classes today |
| 📝 Pending Leaves | Unapproved leave requests |
| ✅ Approved Leaves | Approved leave count |
| ❌ Rejected Leaves | Rejected leave count |
| ⚠️ Debarred | Students below 75% attendance |

#### Charts
| Chart | Type | Shows |
|-------|------|-------|
| Attendance Rate | Progress Ring | Overall attendance percentage |
| Branch Distribution | Bar Chart | Students per branch |
| Year-wise Students | Pie Chart | Students per study year |
| 7-Day Trend | Line Chart | Attendance trend over last 7 days |

#### Navigation Tiles (5)
| Tile | Icon | Route | Description |
|------|------|-------|-------------|
| Analytics | 📊 | `SAAnalytics` | Detailed charts & insights |
| Data Logs | 📋 | `SADataLogs` | Raw data records & exports |
| Activity | ⚡ | `SAActivity` | System activity feed |
| Branches | 🏛️ | `ManageBranches` | Department management (shared with Admin) |
| Rollover | 🔄 | `BranchAllocation` | Student transfer (shared with Admin) |

### Bottom Tab Bar (4 Tabs)

| Tab | Screen | Description |
|-----|--------|-------------|
| 🏠 Home | `SADashboard` | Dashboard with KPIs and charts |
| 📊 Analytics | `SAAnalytics` | Deep analytics |
| 📋 Data | `SADataLogs` | Data logs with pagination |
| ⚡ Activity | `SAActivity` | System activity feed |

---

### Analytics Screen (3 Tabs)
| Tab | Charts & Data |
|-----|---------------|
| **Attendance** | Attendance rate ring, branch-wise attendance bar chart, year-wise breakdown, 7-day trend line |
| **Marks** | Average marks by subject bar chart, grade distribution, top performers |
| **Leaves** | Leave status pie chart (pending/approved/rejected), branch-wise leave stats, monthly trend |

### Data Logs Screen (3 Tabs)
| Tab | Content | Actions |
|-----|---------|---------|
| **📋 Attendance** | Individual attendance records: student, date, status, subject | Load More pagination |
| **✉️ Leaves** | Leave applications: student, dates, reason, status with color coding | Load More pagination |
| **🔔 Notifications** | Sent notifications: title, target, sender, date | Load More pagination |

All tabs support **Pull-to-refresh**.

### Activity Screen
| Element | Action |
|---------|--------|
| Activity feed | Chronological list of system events |
| Event types | Attendance (📸), Leave Approved (✅), Leave Rejected (❌), Token (🔑), Notification (🔔) |
| Each event | Shows type icon, description, timestamp, actor |
| Pull-to-refresh | Reloads activity feed |
| Time formatting | Relative time (e.g., "2 hours ago") |

---

## Backend API Endpoints Summary

### Student APIs
| Endpoint | Method | Used By |
|----------|--------|---------|
| `/student/login` | POST | Student Login |
| `/student/subjects/{college_id}` | GET | Dashboard subjects |
| `/student/attendance-summary/{college_id}` | GET | Attendance overview |
| `/student/pending-ratings/{college_id}` | GET | Pending faculty ratings |
| `/student/timetable/{college_id}` | GET | Student timetable |
| `/student/marks/{college_id}` | GET | Marks display |
| `/student/leave/{college_id}` | POST | Apply for leave |
| `/student/leave-applications/{college_id}` | GET | Leave history |
| `/student/notifications/{college_id}` | GET | Notifications |
| `/student/faculty-rating` | POST | Submit faculty rating |
| `/student/assignments/{college_id}` | GET | Assignments list |

### Teacher APIs
| Endpoint | Method | Used By |
|----------|--------|---------|
| `/teacher/login` | POST | Teacher Login |
| `/teacher/today-classes` | GET | Dashboard classes |
| `/teacher/profile` | GET | Profile + batch admin status |
| `/teacher/my-subjects` | GET | Subject list |
| `/teacher/assignments` | GET/POST/DELETE | Assignment CRUD |
| `/attendance/scan` | POST | AI face scan |
| `/attendance/scan-status/{task_id}` | GET | Poll scan results |
| `/attendance/submit` | POST | Submit attendance |
| `/attendance/students` | GET | Get student roster |
| `/teacher/marks/students` | GET | Get students for marks |
| `/teacher/marks/submit` | POST | Submit marks |

### Admin APIs
| Endpoint | Method | Used By |
|----------|--------|---------|
| `/admin/dashboard-stats` | GET | Dashboard KPIs |
| `/admin/branches` | GET/POST/DELETE | Branch CRUD |
| `/admin/teachers` | GET/POST/PUT/DELETE | Teacher CRUD |
| `/admin/sections` | GET | Section management |
| `/admin/subjects` | GET/POST/DELETE | Subject CRUD |
| `/admin/students` | GET | Student directory |
| `/admin/timetable/*` | Various | Timetable management |
| `/admin/notifications` | GET/POST/DELETE | Notification CRUD |
| `/admin/debarred` | GET | Debarred report |
| `/admin/faculty-ratings` | GET | Faculty ratings |
| `/admin/leave-log` | GET | Leave records |
| `/admin/attendance-overview` | GET | Attendance stats |

### Super Admin APIs
| Endpoint | Method | Used By |
|----------|--------|---------|
| `/super-admin/login` | POST | Super Admin Login |
| `/super-admin/dashboard` | GET | Dashboard KPIs + charts |
| `/super-admin/branches` | GET | Branch list |
| `/super-admin/analytics` | GET | Analytics data |
| `/super-admin/data-logs` | GET | Paginated data records |
| `/super-admin/activity` | GET | System activity feed |
| `/super-admin/students/transfer` | POST | Student transfer + data cleanup |
