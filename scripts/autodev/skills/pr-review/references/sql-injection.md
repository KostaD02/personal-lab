# SQL Injection — Review Reference

The rule: **user input never becomes SQL syntax.** It arrives as a bound
parameter, or it does not arrive at all.

## Parameterized queries by language

**Python**
```python
# ❌ String formatting — injectable regardless of which style
cursor.execute(f"SELECT * FROM users WHERE email = '{email}'")
cursor.execute("SELECT * FROM users WHERE email = '%s'" % email)

# ✅ Parameters passed separately
cursor.execute("SELECT * FROM users WHERE email = %s", (email,))

# ✅ SQLAlchemy Core
stmt = select(User).where(User.email == email)
```

**Node.js / TypeScript**
```typescript
// ❌ Template literal into the query
client.query(`SELECT * FROM users WHERE email = '${email}'`);

// ✅ Placeholders + values array
client.query('SELECT * FROM users WHERE email = $1', [email]);

// ✅ Prisma
prisma.user.findFirst({ where: { email } });

// ⚠️ Prisma raw escape hatches — $queryRawUnsafe takes a plain string
prisma.$queryRawUnsafe(`SELECT * FROM users WHERE email = '${email}'`); // ❌
prisma.$queryRaw`SELECT * FROM users WHERE email = ${email}`;           // ✅ tagged template, parameterized
```

The Prisma pair above is a common review trap: `$queryRaw` as a **tagged
template** is safe, but the same text passed as a **string argument** is not.
Check which one it is.

**Java**
```java
// ❌ Concatenation into Statement
stmt.executeQuery("SELECT * FROM users WHERE email = '" + email + "'");

// ✅ PreparedStatement
PreparedStatement ps = conn.prepareStatement("SELECT * FROM users WHERE email = ?");
ps.setString(1, email);

// ✅ JPA
@Query("SELECT u FROM User u WHERE u.email = :email")
User findByEmail(@Param("email") String email);
```

**Go**
```go
// ❌ Sprintf into the query
db.Query(fmt.Sprintf("SELECT * FROM users WHERE email = '%s'", email))

// ✅ Placeholders
db.Query("SELECT * FROM users WHERE email = $1", email)
```

**PHP / C#**
```php
// ✅ PDO
$stmt = $pdo->prepare('SELECT * FROM users WHERE email = :email');
$stmt->execute(['email' => $email]);
```
```csharp
// ✅ ADO.NET
cmd.CommandText = "SELECT * FROM users WHERE email = @email";
cmd.Parameters.AddWithValue("@email", email);
```

## ORM escape hatches to audit

ORMs are safe by default; the bugs live in the raw-SQL doors. Grep for these:

| ORM | Unsafe when interpolated |
|---|---|
| Django | `.raw()`, `.extra()`, `RawSQL()` |
| SQLAlchemy | `text()` with f-strings, `.from_statement()` |
| Prisma | `$queryRawUnsafe`, `$executeRawUnsafe` |
| TypeORM | `.query()`, `.where('... ' + input)` |
| Sequelize | `sequelize.query()`, `Sequelize.literal()` |
| ActiveRecord | `where("... #{input}")`, `find_by_sql` |
| Hibernate | `createQuery` / `createNativeQuery` with concatenation |

ActiveRecord deserves specific attention — `where("name = '#{name}'")` is
injectable while `where("name = ?", name)` and `where(name: name)` are not, and
the three look nearly identical in a diff.

## Dynamic identifiers — the case parameters can't solve

Table names, column names, sort directions and `LIMIT` values **cannot** be
bound as parameters. Placeholders only work for values.

```typescript
// ❌ No amount of parameterization helps here
const rows = await db.query(`SELECT * FROM users ORDER BY ${sortBy} ${dir}`);

// ✅ Allowlist — map untrusted input to known-good literals
const SORTABLE = { name: 'name', created: 'created_at' } as const;
const DIRS = { asc: 'ASC', desc: 'DESC' } as const;

const col = SORTABLE[sortBy as keyof typeof SORTABLE];
const direction = DIRS[dir as keyof typeof DIRS];
if (!col || !direction) throw new Error('invalid sort');

await db.query(`SELECT * FROM users ORDER BY ${col} ${direction}`);
```

The allowlist must map to constants, not merely validate the input. A regex
check like `/^[a-z_]+$/` still lets an attacker name any column in the table —
including ones the query was never meant to expose.

For genuinely dynamic identifiers, use the driver's quoting helper
(`pg-format`'s `%I`, `psycopg.sql.Identifier`) rather than hand-rolled quoting.

## Second-order injection

Input stored safely, then concatenated later, is still injection. A username
parameterized on `INSERT` and interpolated into a query on read is exploitable.
Trace where stored values are *used*, not just where they enter.

## Review checklist

- [ ] No string concatenation, f-strings, `%`, `.format()` or template literals
      building SQL from request data
- [ ] Every raw-SQL escape hatch reviewed and justified
- [ ] Dynamic identifiers resolved through an allowlist mapping to constants
- [ ] Values read back from the database not concatenated into later queries
- [ ] DB account has least privilege (no `DROP`/`GRANT` for an app that only reads)
- [ ] Errors do not return raw driver messages to the client

## Detection

```bash
semgrep --config 'p/sql-injection'
bandit -r .            # Python
npm audit && eslint --plugin security
gosec ./...            # Go
brakeman               # Rails
```

Static analysis catches the obvious concatenation and misses the interesting
cases — treat a clean scan as a starting point, not a result.
