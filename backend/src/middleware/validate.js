export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const errors = result.error.flatten().fieldErrors;
      return res.status(400).json({
        error: 'Validation failed',
        fields: Object.fromEntries(
          Object.entries(errors).map(([key, msgs]) => [key, msgs[0]])
        ),
      });
    }
    req.body = result.data;
    next();
  };
}
