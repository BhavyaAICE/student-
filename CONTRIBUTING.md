# Contributing to Student Attendance System

Thank you for your interest in contributing! This document provides guidelines and instructions for contributing to this project.

## 📋 Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Getting Started](#getting-started)
- [Development Workflow](#development-workflow)
- [Coding Standards](#coding-standards)
- [Submitting Changes](#submitting-changes)
- [Reporting Bugs](#reporting-bugs)
- [Feature Requests](#feature-requests)

## Code of Conduct

### Our Standards

- Be respectful and inclusive
- Accept constructive criticism gracefully
- Focus on what is best for the community
- Show empathy towards other community members

## Getting Started

### Prerequisites

- Python 3.10 or higher
- PostgreSQL 15+ (for production testing)
- Redis (for background tasks)
- Git

### Setting Up Development Environment

1. **Fork and clone the repository**
```bash
git clone https://github.com/Ailish-tech/Student-attendnace-system.git
cd student-attendance-system
```

2. **Create a virtual environment**
```bash
python -m venv venv

# Windows
venv\Scripts\activate

# Linux/Mac
source venv/bin/activate
```

3. **Install dependencies**
```bash
pip install -r requirements.txt
pip install -r requirements-dev.txt  # If available
```

4. **Setup environment**
```bash
cp .env.example .env
# Edit .env with your development settings
```

5. **Run the application**
```bash
uvicorn app.main:app --reload
```

## Development Workflow

### 1. Create a Branch

Always create a new branch for your work:

```bash
git checkout -b feature/your-feature-name
# or
git checkout -b fix/bug-description
```

Branch naming conventions:
- `feature/` - New features
- `fix/` - Bug fixes
- `docs/` - Documentation updates
- `refactor/` - Code refactoring
- `test/` - Adding tests

### 2. Make Your Changes

- Write clean, readable code
- Follow the coding standards (below)
- Add tests for new features
- Update documentation as needed

### 3. Test Your Changes

```bash
# Run all tests
pytest

# Run specific test file
pytest tests/test_your_feature.py

# Run with coverage
pytest --cov=app --cov-report=html
```

### 4. Commit Your Changes

```bash
git add .
git commit -m "feat: add student bulk upload feature"
```

**Commit Message Format**:
```
type: subject

body (optional)

footer (optional)
```

**Types**:
- `feat` - New feature
- `fix` - Bug fix
- `docs` - Documentation changes
- `style` - Code style changes (formatting)
- `refactor` - Code refactoring
- `test` - Adding tests
- `chore` - Maintenance tasks

**Examples**:
```
feat: add Excel export for attendance reports
fix: resolve face recognition accuracy issue
docs: update deployment guide for Docker
```

### 5. Push and Create Pull Request

```bash
git push origin feature/your-feature-name
```

Then create a Pull Request on GitHub with:
- Clear title and description
- Reference to related issues
- Screenshots (if UI changes)
- Testing instructions

## Coding Standards

### Python Style Guide

Follow PEP 8 with these specifics:

**Formatting**:
- Use 4 spaces for indentation (no tabs)
- Maximum line length: 120 characters
- Use double quotes for strings
- Use trailing commas in multi-line structures

**Naming Conventions**:
```python
# Classes - PascalCase
class StudentManager:
    pass

# Functions/Methods - snake_case
def mark_attendance():
    pass

# Constants - UPPER_SNAKE_CASE
MAX_UPLOAD_SIZE = 10_000_000

# Variables - snake_case
student_name = "John"
```

**Imports**:
```python
# Standard library imports
import os
import sys

# Third-party imports
from fastapi import FastAPI, Depends
import numpy as np

# Local imports
from app.models import Student
from app.config import settings
```

**Comments and Docstrings**:
```python
def mark_attendance(student_id: int, timestamp: datetime) -> bool:
    """
    Mark attendance for a student.
    
    Args:
        student_id: The unique identifier of the student
        timestamp: The time when attendance is marked
        
    Returns:
        True if attendance was marked successfully, False otherwise
        
    Raises:
        StudentNotFoundError: If student_id doesn't exist
    """
    pass
```

### Code Quality Tools

Before submitting, run:

```bash
# Format code
black app/

# Sort imports
isort app/

# Check style
flake8 app/

# Type checking (optional)
mypy app/
```

### Testing Guidelines

- Write unit tests for all new features
- Maintain test coverage above 80%
- Use descriptive test names
- Test edge cases and error conditions

```python
def test_mark_attendance_success():
    """Test successful attendance marking"""
    result = mark_attendance(student_id=1, timestamp=now())
    assert result is True

def test_mark_attendance_invalid_student():
    """Test attendance with non-existent student"""
    with pytest.raises(StudentNotFoundError):
        mark_attendance(student_id=999, timestamp=now())
```

## Submitting Changes

### Pull Request Checklist

Before submitting a PR, ensure:

- [ ] Code follows the style guidelines
- [ ] All tests pass
- [ ] New tests added for new features
- [ ] Documentation updated (if needed)
- [ ] No merge conflicts
- [ ] Commit messages are clear
- [ ] PR description is detailed

### Pull Request Template

```markdown
## Description
Brief description of changes

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update

## Testing
How was this tested?

## Screenshots (if applicable)

## Checklist
- [ ] My code follows the style guidelines
- [ ] I have performed a self-review
- [ ] I have commented my code where needed
- [ ] I have updated the documentation
- [ ] My changes generate no new warnings
- [ ] I have added tests
- [ ] All tests pass
```

## Reporting Bugs

### Before Reporting

1. Check existing issues
2. Verify it's reproducible
3. Test on the latest version

### Bug Report Template

```markdown
**Describe the bug**
Clear description of what the bug is.

**To Reproduce**
Steps to reproduce:
1. Go to '...'
2. Click on '...'
3. See error

**Expected behavior**
What you expected to happen.

**Screenshots**
If applicable, add screenshots.

**Environment:**
- OS: [e.g., Ubuntu 22.04]
- Python version: [e.g., 3.10.5]
- Browser: [e.g., Chrome 120]

**Additional context**
Any other context about the problem.
```

## Feature Requests

### Feature Request Template

```markdown
**Is your feature request related to a problem?**
Clear description of the problem.

**Describe the solution you'd like**
Clear description of what you want to happen.

**Describe alternatives you've considered**
Alternative solutions or features.

**Additional context**
Mockups, diagrams, or examples.
```

## Development Tips

### Useful Commands

```bash
# Start development server
uvicorn app.main:app --reload

# Run Redis (Windows)
redis-server.exe

# Run Redis (Linux)
redis-server

# Start Celery worker
celery -A app.celery_worker worker --loglevel=info

# Create database backup
pg_dump -U postgres attendance_db > backup.sql

# Run linters
black . && isort . && flake8 .

# Run tests with coverage
pytest --cov=app --cov-report=html
```

### Project Structure

```
app/
├── main.py              # FastAPI app initialization
├── models.py            # Database models
├── database.py          # Database configuration
├── config.py            # App configuration
├── dependencies.py      # FastAPI dependencies
├── celery_worker.py     # Background tasks
└── routers/             # API endpoints
    ├── students.py
    ├── attendance.py
    └── admin.py
```

## Questions?

If you have questions:
- Check the documentation first
- Search existing issues
- Create a new discussion on GitHub
- Ask in pull request comments

## License

By contributing, you agree that your contributions will be licensed under the same license as the project.

---

Thank you for contributing! 🎉
