# Contributing to Showkeeper

Thank you for your interest in contributing to Showkeeper! We welcome contributions from developers of all skill levels.

## 🚀 Getting Started

### Prerequisites
- Node.js 22.18 or newer, and npm
- Git

### Setting Up Your Development Environment

1. **Fork the repository**
   ```bash
   git clone https://github.com/brittytino/showkeeper-theatre-management-system.git
   cd showkeeper-theatre-management-system
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Start the development server**
   ```bash
   npm run dev
   ```
   Open http://localhost:5173. Data is kept in `data/`, which Git ignores.

## 🤝 How to Contribute

### Reporting Bugs
- Use the GitHub issue tracker
- Describe the bug clearly with steps to reproduce
- Include screenshots if applicable
- Mention your browser and operating system

### Suggesting Features
- Open an issue with the "feature request" label
- Describe the feature and its benefits
- Discuss implementation approaches if you have ideas

### Code Contributions

#### Branch Naming Convention
- `feature/feature-name` for new features
- `bugfix/bug-description` for bug fixes
- `docs/documentation-update` for documentation
- `refactor/component-name` for refactoring

#### Commit Message Format
```
type(scope): description

[optional body]

[optional footer]
```

Types:
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `style`: Code style changes
- `refactor`: Code refactoring
- `test`: Adding tests
- `chore`: Maintenance tasks

Examples:
```
feat(admin): add movie bulk upload functionality
fix(booking): resolve seat selection bug in mobile view
docs(readme): update installation instructions
```

#### Pull Request Process

1. **Create a feature branch**
   ```bash
   git checkout -b feature/amazing-feature
   ```

2. **Make your changes**
   - Write clean, readable code
   - Follow the existing code style
   - Add comments for complex logic
   - Update documentation if needed

3. **Test your changes**
   ```bash
   npm test
   npm run typecheck
   npm run lint
   npm run build
   npm run build:landing
   ```

4. **Commit your changes**
   ```bash
   git add .
   git commit -m "feat(scope): add amazing feature"
   ```

5. **Push to your fork**
   ```bash
   git push origin feature/amazing-feature
   ```

6. **Create a Pull Request**
   - Use a clear title and description
   - Reference any related issues
   - Include screenshots for UI changes
   - Ensure all checks pass

## 📝 Code Style Guidelines

### TypeScript
- Use TypeScript for all new code
- Define proper interfaces and types
- Avoid `any` type unless absolutely necessary
- Use meaningful variable and function names

### React
- Use functional components with hooks
- Follow React best practices
- Use proper prop types
- Implement proper error boundaries

### CSS/Styling
- Use Tailwind CSS classes
- Follow the existing design system
- Ensure responsive design
- Test on multiple screen sizes

### Database
- Use proper SQL practices
- Add schema changes in `server/db.ts` so existing theatres upgrade on start
- Test database operations thoroughly
- Follow the existing database patterns

## 🧪 Testing

### Running Tests
```bash
npm run lint          # ESLint checks
npm test              # API tests on a temporary database
npm run typecheck     # Types for the app and server
npm run build         # Build test
```

### Writing Tests
- Write unit tests for utility functions
- Test database operations
- Include integration tests for critical flows

## 📚 Documentation

### Code Documentation
- Add JSDoc comments for functions
- Document complex algorithms
- Include usage examples
- Keep documentation up to date

### README Updates
- Update installation instructions if needed
- Add new features to the feature list
- Include screenshots for UI changes
- Update the technology stack if applicable

## 🏗️ Project Structure

```
server/                 # Express API, SQLite database, sales rules
shared/                 # Code used by both the server and the app
src/
├── components/app/     # Theatre components: seat map, food menu, posters
├── components/ui/      # shadcn/ui components
├── lib/                # API client, formatting, PDF tickets
├── pages/              # Customer pages, admin/ and display/
└── three/              # 3D auditorium
landing/                # 3D landing page
tests/                  # API tests
```

The server runs TypeScript directly, so use only syntax that can be erased (no enums or parameter properties) and include `.ts` in its imports.

## 🎯 Areas for Contribution

### High Priority
- 🐛 Bug fixes
- 🔒 Security improvements
- ♿ Accessibility enhancements
- 📱 Mobile responsiveness
- ⚡ Performance optimizations

### Medium Priority
- 🎨 UI/UX improvements
- 🌐 Internationalization
- 📊 Analytics integration
- 🔔 Notification system
- 📧 Email templates

### Low Priority
- 🧪 Additional testing
- 📖 Documentation improvements
- 🎭 Animation enhancements
- 🔧 Developer tools
- 📈 SEO optimizations

## 🚫 What Not to Contribute

- Breaking changes without discussion
- Code that doesn't follow our style guide
- Features that significantly increase bundle size
- Dependencies with security vulnerabilities
- Code without proper documentation

## 💬 Communication

### Getting Help
- GitHub Discussions for general questions
- GitHub Issues for bugs and feature requests
- Discord for real-time chat (coming soon)

### Code Reviews
- All contributions require code review
- Be respectful and constructive
- Address feedback promptly
- Learn from the review process

## 🏆 Recognition

Contributors will be:
- Listed in the README
- Mentioned in release notes
- Invited to join the core team (for significant contributions)
- Given credit in the application

## 📋 Checklist for Contributors

Before submitting a PR, ensure:
- [ ] Code follows the style guidelines
- [ ] All tests pass
- [ ] Documentation is updated
- [ ] Commit messages follow the convention
- [ ] PR description is clear and complete
- [ ] Screenshots included for UI changes
- [ ] No breaking changes (or properly documented)

## 🤔 Questions?

Don't hesitate to ask questions! We're here to help:
- Open a GitHub Discussion
- Comment on relevant issues
- Reach out to maintainers

Thank you for contributing to Showkeeper! 🎬✨
