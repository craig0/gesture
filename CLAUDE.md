# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a spec-driven project using OpenSpec. Feature development flows through structured artifacts (proposal → design → specs → tasks) rather than direct code implementation.

## Development Workflow

Use the openspec CLI to manage changes:

```bash
openspec new change <name>    # Create a new change
openspec status             # Show current progress
openspec apply              # Apply completed artifacts
```

Slash commands are available via `/opsx`:
- `/opsx:propose` - Create a new proposal
- `/opsx:design` - Add design document
- `/opsx:tasks` - Generate task list
- `/opsx:status` - Check change progress

## Custom Skills

Four custom skills handle the openspec workflow:
- `openspec-apply-change` - Apply changes from artifacts
- `openspec-archive-change` - Archive completed changes
- `openspec-explore` - Explore project structure
- `openspec-propose` - Create new proposals

## Artifact Flow

Every change must complete all 4 artifacts before code is generated:
1. **proposal** - What and why
2. **design** - How it works
3. **specs** - Technical specifications
4. **tasks** - Implementation steps