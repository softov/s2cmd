import { createInterface } from "node:readline";
import { ArgumentError } from "@cofold/commands";

/**
 * A question for the person at the terminal, answered on stdin.
 *
 * `hidden` reads without echo, for a password: nothing typed reaches the
 * screen, the scrollback or a recording of the session.
 */
export type Prompt = (label: string, options: { hidden: boolean }) => Promise<string>;

/**
 * The terminal's prompt, or none when nobody is there to answer.
 *
 * Both ends must be a terminal: stdin to type into, and stderr, where the
 * question goes so that stdout stays the command's own output. Under a pipe, a
 * script or an MCP client there is no prompt, and the missing value is the
 * error it always was.
 */
export function terminalPrompt(): Prompt | undefined {
  if (process.stdin.isTTY !== true || process.stderr.isTTY !== true) return undefined;
  return async (label, { hidden }) => hidden ? await readHidden(label) : await readLine(label);
}

/** What Ctrl+C, or Ctrl+D on an empty line, means at either prompt. */
const cancelled = (label: string): ArgumentError => new ArgumentError(`${label} was not given: cancelled`);

/** One echoed line. Ctrl+C, and Ctrl+D on an empty line, cancel it. */
function readLine(label: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = createInterface({ input: process.stdin, output: process.stderr, terminal: true });
    let answered = false;
    reader.once("SIGINT", () => { reader.close(); });
    reader.once("close", () => {
      if (answered) return;
      process.stderr.write("\n");
      reject(cancelled(label));
    });
    reader.question(`${label}: `, (answer) => {
      answered = true;
      reader.close();
      resolve(answer.trim());
    });
  });
}

/** One line in raw mode, echoing nothing, with Backspace, Enter and Ctrl+C. */
function readHidden(label: string): Promise<string> {
  const input = process.stdin;
  return new Promise((resolve, reject) => {
    let value = "";
    const raw = input.isRaw;
    const finish = (error?: Error): void => {
      input.off("data", onData);
      input.setRawMode(raw);
      input.pause();
      process.stderr.write("\n");
      if (error) reject(error); else resolve(value);
    };
    const onData = (chunk: Buffer | string): void => {
      for (const character of String(chunk)) {
        if (character === "\r" || character === "\n") { finish(); return; }
        if (character === "\u0003" || (character === "\u0004" && value === "")) { finish(cancelled(label)); return; }
        if (character === "\u007f" || character === "\b") value = [...value].slice(0, -1).join("");
        else if (character >= " ") value += character;
      }
    };
    process.stderr.write(`${label}: `);
    input.setRawMode(true);
    input.setEncoding("utf8");
    input.on("data", onData);
    input.resume();
  });
}
