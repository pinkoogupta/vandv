import { asyncHandler } from "../utils/asyncHandler.js";
import { apiError } from "../utils/apiError.js";
import { User } from "../models/user.model.js";

import { apiResponse } from "../utils/apiResponse.js";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

const generateAccessAndRefreshToken = async (userId) => {
  try {
    const user = await User.findById(userId);
    const accessToken = user.generateAccessToken();
    const refreshToken = user.generateRefreshToken();

    // add the value to the object
    user.accessToken = refreshToken;
    user.refreshToken = refreshToken;

    await user.save({ validateBeforeSave: false });

    return { accessToken, refreshToken };
  } catch (error) {
    apiError(
      res,
      500,
      false,
      "something went wrong while generating refresh and access token"
    );
    return;
  }
};

const registerUser = asyncHandler(async (req, res) => {
 
  const { fullName, email, username, password } = req.body;

  const missingFields = [];

  if (!fullName) missingFields.push("full name");
  if (!email) missingFields.push("email");
  else if (
    !(
      email.includes("@gmail.com") ||
      email.includes("@outlook.com") ||
      email.includes("@yahoo.com")
    )
  )
    missingFields.push("use valid extension");
  if (!username) missingFields.push("username");
  if (!password) missingFields.push("password");
  if (!("avatar" in req.files)) missingFields.push("avatar ");
  if (!("coverImage" in req.files)) missingFields.push("coverImage");

  if (missingFields.length > 0) {
    const error = `The following fields are required: ${missingFields.join(", ")}`;
    apiError(res, 400, false, error);
    return;
  }

  const existedUser = await User.findOne({
    $or: [{ username }, { email }],
  });
  if (existedUser) {
    apiError(res, 409, false, "User with email or username already exists");
    return;
  }


  const avatarLocalPath = req.files?.avatar[0]?.path;
  const coverImageLocalPath = req.files?.coverImage[0]?.path;

  const avatarResponse = await uploadOnCloudinary(avatarLocalPath);
  const coverImageResponse = await uploadOnCloudinary(coverImageLocalPath);

  const user = await User.create({
    fullName,
    avatar: avatarResponse?.url || "",

    coverImage: coverImageResponse?.url || "",
    email,
    password,
    username: username.toLowerCase(),
  });
  const createdUser = await User.findById(user._id).select(
    "-password -refreshToken"
  );
  if (!createdUser) {
    apiError(
      res,
      500,
      false,
      "Something went wrong while registering the user"
    );
    return;
  }
  return res
    .status(201)
    .json(new apiResponse(200, createdUser, "User registered Successfully"));
});

const loginUser = asyncHandler(async (req, res) => {
  

  const { email, username, password } = req.body;
 

  if (!username && !email) {
    apiError(res, 400, false, "username or email is required");
    return;
  }
 

  const user = await User.findOne({
    $or: [{ username }, { email }],
  });
  if (!user) {
    apiError(res, 404, false, "user doesn't exist");
    return;
  }

  //4.password check
  const isPasswordValid = await user.isPasswordCorrect(password);

  if (!isPasswordValid) {
    apiError(res, 401, false, "password incorrect or invalid user credentials");
    return;
  }

  //5.generate access and refresh token

  //there can be a time taking situation to generate these two.
  const { accessToken, refreshToken } = await generateAccessAndRefreshToken(
    user._id
  );

  //it's a optional step to get the token generation and call the db
  const loggedInUser = await User.findById(user._id).select(
    "-password -refreshToken"
  );

  //6.send cookies
  const options = {
    httpOnly: true,
    secure: true,
  };

  return res
    .status(200)
    .cookie("accessToken", accessToken, options)
    .cookie("refreshToken", refreshToken, options)
    .json(
      new apiResponse(
        200,
        {
          user: loggedInUser,
          accessToken,
          refreshToken,
        },
        "user logged in successfully"
      )
    );
});






export {
  registerUser,
  loginUser,
  
};
