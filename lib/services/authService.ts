import { User } from "@/lib/models/User";

export async function seedUsers() {
  const usersToSeed = [
    {
      username: "admin",
      password: "admin123456",
      role: "admin",
    },
    {
      username: "meter",
      password: "meter123456",
      role: "meter",
    },
    {
      username: "ont",
      password: "ont123456",
      role: "ont",
    },
  ];

  let createdCount = 0;

  for (const userData of usersToSeed) {
    const existingUser = await User.findOne({ username: userData.username });

    if (!existingUser) {
      // Create user. The pre-save hook will hash the password.
      await User.create(userData);
      createdCount++;
      console.log(`[Seed] Created user: ${userData.username} (${userData.role})`);
    } else {
      console.log(`[Seed] User ${userData.username} already exists, skipping.`);
    }
  }

  return createdCount;
}

export async function login(username: string, password: string) {
  // Find user and explicitly select the password field because it has select: false in the schema
  const user = await User.findOne({ username }).select("+password");

  if (!user) {
    return null; // User not found
  }

  // Compare the provided password with the hashed password
  const isMatch = await user.comparePassword(password);

  if (!isMatch) {
    return null; // Invalid password
  }

  // Return user without password
  const userObj = user.toObject();
  delete userObj.password;

  return {
    id: userObj._id.toString(),
    username: userObj.username,
  };
}
