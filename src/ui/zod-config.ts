// Zod otherwise probes for eval(), which our security policy blocks. Import this first.
import { z } from "zod/v4";
z.config({ jitless: true });
