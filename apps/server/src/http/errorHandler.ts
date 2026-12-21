import type { ErrorRequestHandler } from 'express'
import { ZodError } from 'zod'
import { HttpError } from './httpError'

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message })
    return
  }
  if (error instanceof ZodError) {
    res.status(400).json({ error: 'Validation failed', issues: error.issues })
    return
  }
  if (typeof error?.status === 'number' && error.status < 500) {
    res.status(error.status).json({ error: error.message })
    return
  }
  console.error(error)
  res.status(500).json({ error: 'Internal server error' })
}
