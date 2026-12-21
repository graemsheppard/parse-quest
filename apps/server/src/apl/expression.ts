export type Expr =
  | { kind: 'num'; value: number }
  | { kind: 'ident'; name: string }
  | { kind: 'unary'; op: '!' | '-'; operand: Expr }
  | { kind: 'binary'; op: string; left: Expr; right: Expr }

export class ExpressionError extends Error {}

type Token = { type: 'num'; value: number } | { type: 'ident'; name: string } | { type: 'op'; op: string }

const OPERATORS = ['<=', '>=', '!=', '==', '&&', '||', '<', '>', '=', '&', '|', '+', '-', '*', '/', '!', '(', ')']

function tokenize(source: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < source.length) {
    const ch = source[i]
    if (/\s/.test(ch)) {
      i++
      continue
    }
    const number = /^\d+(\.\d+)?/.exec(source.slice(i))
    if (number) {
      tokens.push({ type: 'num', value: Number(number[0]) })
      i += number[0].length
      continue
    }
    const ident = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(source.slice(i))
    if (ident) {
      tokens.push({ type: 'ident', name: ident[0] })
      i += ident[0].length
      continue
    }
    const op = OPERATORS.find((candidate) => source.startsWith(candidate, i))
    if (!op) throw new ExpressionError(`Unexpected character '${ch}'`)
    tokens.push({ type: 'op', op })
    i += op.length
  }
  return tokens
}

class Parser {
  private pos = 0

  constructor(private readonly tokens: Token[]) {}

  parse(): Expr {
    const expr = this.parseOr()
    if (this.pos < this.tokens.length) throw new ExpressionError('Unexpected trailing tokens')
    return expr
  }

  private peekOp(...ops: string[]): string | null {
    const token = this.tokens[this.pos]
    return token?.type === 'op' && ops.includes(token.op) ? token.op : null
  }

  private binaryLevel(next: () => Expr, ...ops: string[]): Expr {
    let left = next()
    for (let op = this.peekOp(...ops); op; op = this.peekOp(...ops)) {
      this.pos++
      left = { kind: 'binary', op, left, right: next() }
    }
    return left
  }

  private parseOr = (): Expr => this.binaryLevel(this.parseAnd, '|', '||')
  private parseAnd = (): Expr => this.binaryLevel(this.parseCompare, '&', '&&')

  private parseCompare = (): Expr => {
    const left = this.parseAdd()
    const op = this.peekOp('<=', '>=', '!=', '==', '<', '>', '=')
    if (!op) return left
    this.pos++
    return { kind: 'binary', op, left, right: this.parseAdd() }
  }

  private parseAdd = (): Expr => this.binaryLevel(this.parseMul, '+', '-')
  private parseMul = (): Expr => this.binaryLevel(this.parseUnary, '*', '/')

  private parseUnary = (): Expr => {
    const op = this.peekOp('!', '-')
    if (op) {
      this.pos++
      return { kind: 'unary', op: op as '!' | '-', operand: this.parseUnary() }
    }
    return this.parsePrimary()
  }

  private parsePrimary(): Expr {
    const token = this.tokens[this.pos++]
    if (!token) throw new ExpressionError('Unexpected end of expression')
    if (token.type === 'num') return { kind: 'num', value: token.value }
    if (token.type === 'ident') return { kind: 'ident', name: token.name }
    if (token.op === '(') {
      const inner = this.parseOr()
      if (this.peekOp(')') === null) throw new ExpressionError("Expected ')'")
      this.pos++
      return inner
    }
    throw new ExpressionError(`Unexpected '${token.op}'`)
  }
}

export function parseExpression(source: string): Expr {
  return new Parser(tokenize(source)).parse()
}

export function collectIdentifiers(expr: Expr, out: string[] = []): string[] {
  if (expr.kind === 'ident') out.push(expr.name)
  else if (expr.kind === 'unary') collectIdentifiers(expr.operand, out)
  else if (expr.kind === 'binary') {
    collectIdentifiers(expr.left, out)
    collectIdentifiers(expr.right, out)
  }
  return out
}

export function evaluateExpression(expr: Expr, resolve: (name: string) => number): number {
  switch (expr.kind) {
    case 'num':
      return expr.value
    case 'ident':
      return resolve(expr.name)
    case 'unary': {
      const value = evaluateExpression(expr.operand, resolve)
      return expr.op === '!' ? (value ? 0 : 1) : -value
    }
    case 'binary': {
      const left = evaluateExpression(expr.left, resolve)
      const right = evaluateExpression(expr.right, resolve)
      switch (expr.op) {
        case '|':
        case '||':
          return left || right ? 1 : 0
        case '&':
        case '&&':
          return left && right ? 1 : 0
        case '<':
          return left < right ? 1 : 0
        case '>':
          return left > right ? 1 : 0
        case '<=':
          return left <= right ? 1 : 0
        case '>=':
          return left >= right ? 1 : 0
        case '=':
        case '==':
          return left === right ? 1 : 0
        case '!=':
          return left !== right ? 1 : 0
        case '+':
          return left + right
        case '-':
          return left - right
        case '*':
          return left * right
        case '/':
          return right === 0 ? 0 : left / right
        default:
          throw new ExpressionError(`Unknown operator '${expr.op}'`)
      }
    }
  }
}
