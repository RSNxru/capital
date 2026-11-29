import { z } from 'zod'

// App-wide default: schemas that omit `message` still yield Spanish errors.
// Field-specific messages written in the interface voice always win.
z.config(z.locales.es())
